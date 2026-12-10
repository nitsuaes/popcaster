#!/usr/bin/env python3
"""Audio → popcast pipeline.

Any audio format ffmpeg can decode (mp3, wav, m4a, flac, ogg, aiff, ...)
is normalized to 16 kHz mono WAV, transcribed with faster-whisper, split
into timestamped bubbles, tagged with TF-IDF keywords, and emitted as a
CreatePopcastRequest JSON document — optionally POSTed to the API.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
import tempfile
import urllib.request
import uuid
from collections import Counter
from pathlib import Path

import numpy as np

from diarize import label_words

# ── Segmentation tuning ────────────────────────────────────
PAUSE_GAP_S = 0.4        # silence longer than this starts a new bubble
SENTENCE_MIN_S = 2.0     # allow sentence-end split only after this duration
SOFT_CAP_S = 7.0         # past this, split at the next clause boundary (, ; :)
MAX_BUBBLE_S = 20.0      # hard cap: split even mid-sentence
MIN_BUBBLE_S = 1.0       # bubbles shorter than this merge into the previous one
ORPHAN_MAX_WORDS = 2     # at a speaker turn, ≤ this many sentence-opening words
ORPHAN_MAX_S = 0.8       #   (within this span) are handed to the new speaker

# ── Keyword extraction ─────────────────────────────────────
STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can",
    "could", "did", "do", "does", "for", "from", "had", "has", "have", "he",
    "her", "hers", "him", "his", "how", "i", "if", "in", "is", "it", "its",
    "just", "like", "me", "my", "no", "not", "of", "on", "or", "our", "out",
    "she", "so", "that", "the", "their", "them", "there", "they", "this",
    "to", "too", "up", "us", "was", "we", "were", "what", "when", "where",
    "which", "who", "will", "with", "would", "you", "your", "yeah", "oh",
    "uh", "um", "right", "okay", "going", "really", "think", "know", "got",
    "about", "because", "into", "then", "than", "over", "also", "very",
}
MAX_KEYWORDS = 3

# Mirrors SPEAKER_COLORS in packages/shared/src/types/speaker.ts.
SPEAKER_COLORS = [
    "#6366f1", "#ec4899", "#10b981", "#f59e0b", "#3b82f6",
    "#ef4444", "#8b5cf6", "#14b8a6", "#f97316", "#84cc16",
]


def fail(msg: str) -> None:
    print(f"error: {msg}", file=sys.stderr)
    sys.exit(1)


def normalize_audio(src: Path, dst: Path) -> None:
    """Convert any ffmpeg-supported input to 16 kHz mono WAV."""
    cmd = [
        "ffmpeg", "-y", "-i", str(src),
        "-ar", "16000", "-ac", "1", "-f", "wav", str(dst),
        "-loglevel", "error",
    ]
    try:
        subprocess.run(cmd, check=True)
    except FileNotFoundError:
        fail("ffmpeg not found — install with `brew install ffmpeg`")
    except subprocess.CalledProcessError as exc:
        fail(f"ffmpeg could not decode {src.name} (exit {exc.returncode})")


def transcribe_words(wav_path: Path, model_name: str, language: str | None):
    """Return a flat list of word dicts: {word, start, end} in seconds."""
    from faster_whisper import WhisperModel  # deferred: heavy import

    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        str(wav_path),
        word_timestamps=True,
        language=language,
        vad_filter=True,  # drop long silence stretches before inference
    )
    print(f"Detected language: {info.language} (p={info.language_probability:.2f})")

    words = []
    for seg in segments:
        for w in seg.words or []:
            text = w.word.strip()
            if text:
                words.append({"word": text, "start": w.start, "end": w.end})
    return words


def fix_turn_orphans(words: list[dict]) -> None:
    """Hand sentence-opening words at a speaker turn to the incoming speaker.

    Diarization boundaries are ~half a window fuzzy, so the first word or two
    of a new speaker's sentence can land on the previous label. Whisper's
    punctuation is a sharper cue: if the outgoing speaker's final words come
    right after a sentence end and the next speaker continues the sentence,
    those words belong to the next speaker. Mutates ``words`` in place.
    """
    sentence_end = re.compile(r"[.!?][\"')\]]*$")
    i = 1
    while i < len(words):
        if words[i]["speaker"] == words[i - 1]["speaker"]:
            i += 1
            continue
        # Walk back over the orphan candidates on the outgoing side.
        j = i - 1
        while (
            j >= 0
            and words[j]["speaker"] == words[i - 1]["speaker"]
            and (i - j) <= ORPHAN_MAX_WORDS
            and not sentence_end.search(words[j]["word"])
        ):
            j -= 1
        orphans = words[j + 1:i]
        if (
            orphans
            and len(orphans) < i  # not the whole preceding turn
            and (j < 0 or sentence_end.search(words[j]["word"]))
            and orphans[-1]["end"] - orphans[0]["start"] <= ORPHAN_MAX_S
            and not sentence_end.search(orphans[-1]["word"])
        ):
            for w in orphans:
                w["speaker"] = words[i]["speaker"]
        i += 1


def split_bubbles(words: list[dict]) -> list[list[dict]]:
    """Group words into utterance bubbles using speaker turns, pauses, sentences, and a cap."""
    bubbles: list[list[dict]] = []
    current: list[dict] = []

    for i, w in enumerate(words):
        if current:
            gap = w["start"] - current[-1]["end"]
            span = current[-1]["end"] - current[0]["start"]
            turn = w.get("speaker") != current[-1].get("speaker")
            if turn or gap > PAUSE_GAP_S or span > MAX_BUBBLE_S:
                bubbles.append(current)
                current = []
        current.append(w)

        span = current[-1]["end"] - current[0]["start"]

        # Sentence-final punctuation closes a sufficiently long bubble.
        if re.search(r"[.!?][\"')\]]*$", w["word"]) and span >= SENTENCE_MIN_S:
            bubbles.append(current)
            current = []
        # Long run-on transcription? Break at clause boundaries past the soft
        # cap so bubbles never become walls of text (whisper often renders
        # sentence breaks as commas).
        elif re.search(r"[,;:][\"')\]]*$", w["word"]) and span >= SOFT_CAP_S:
            bubbles.append(current)
            current = []

    if current:
        bubbles.append(current)

    # Absorb tiny fragments (e.g. a trailing "audio.") into the previous bubble
    # when they're acoustically continuous with it and from the same voice.
    merged: list[list[dict]] = []
    for b in bubbles:
        if not b:
            continue
        span = b[-1]["end"] - b[0]["start"]
        if (
            merged
            and span < MIN_BUBBLE_S
            and len(b) <= 2
            and b[0]["start"] - merged[-1][-1]["end"] < PAUSE_GAP_S * 2
            and b[0].get("speaker") == merged[-1][-1].get("speaker")
        ):
            merged[-1].extend(b)
        else:
            merged.append(b)
    return merged


def join_words(words: list[dict]) -> str:
    """Join whisper word tokens without mangling hyphens/contractions."""
    out = ""
    for w in words:
        token = w["word"]
        if not out:
            out = token
        elif token.startswith(("-", "'", ",", ".", "!", "?", ";", ":", ")", "]", "}", "%")) \
                or out.endswith(("-", "(", "[", "{", "/", "'")):
            out += token
        else:
            out += " " + token
    return out


def tfidf_keywords(bubble_texts: list[str]) -> list[list[dict]]:
    """Top keywords per bubble by TF-IDF. No external NLP deps."""
    tokenized = [
        [t for t in re.findall(r"[a-zA-Z']{3,}", text.lower()) if t not in STOPWORDS]
        for text in bubble_texts
    ]
    doc_freq: Counter = Counter()
    for tokens in tokenized:
        doc_freq.update(set(tokens))

    n_docs = max(len(tokenized), 1)
    results = []
    for tokens in tokenized:
        if not tokens:
            results.append([])
            continue
        tf = Counter(tokens)
        scored = sorted(
            tf.items(),
            key=lambda kv: kv[1] * (math.log(n_docs / (1 + doc_freq[kv[0]])) + 1),
            reverse=True,
        )
        keywords = []
        for token, score in scored[:MAX_KEYWORDS]:
            keywords.append({"value": token, "source": "auto", "score": round(score, 3), "method": "tfidf"})
        results.append(keywords)
    return results


def lda_topics(bubble_texts: list[str], bubble_keywords: list[list[dict]], n_topics: int = 5) -> list[list[str]]:
    """Assign each bubble a list of topic labels via LDA (sklearn).

    Returns a list of topic-name lists, one per bubble.
    Topic names are derived from the single most distinctive term per component
    (highest TF-IDF lift), producing clean single-word labels like ``Interview``
    rather than concatenated raw-term strings.

    Uses LDA for all episodes; for short ones it clamps n_topics low so the
    model isn't forced to fragment sparse data into meaningless components.
    """
    from sklearn.decomposition import LatentDirichletAllocation
    from sklearn.feature_extraction.text import CountVectorizer

    # Tokenize: same stopwords, 3+ char words
    def _tokenizer(text: str) -> list[str]:
        return [t for t in re.findall(r"[a-zA-Z']{3,}", text.lower()) if t not in STOPWORDS]

    vectorizer = CountVectorizer(tokenizer=_tokenizer, lowercase=False, max_features=500)
    doc_term = vectorizer.fit_transform(bubble_texts)

    lda = LatentDirichletAllocation(
        n_components=n_topics,
        random_state=42,
        learning_method="online",
    )
    doc_topics = lda.fit_transform(doc_term)

    # Name each topic by its single most distinctive term.
    feature_names = vectorizer.get_feature_names_out()
    doc_freq = np.array(doc_term.sum(axis=0)).flatten() + 1  # smooth
    topic_names: list[str] = []
    for comp in lda.components_:
        probs = comp / comp.sum()
        lift = np.log(probs * (len(bubble_texts) / doc_freq))
        best_idx = int(lift.argmax())
        topic_names.append(feature_names[best_idx].capitalize())

    # Assign each bubble its dominant topic (probability > 0.3 threshold)
    results: list[list[str]] = []
    for dist in doc_topics:
        bubble_topics = [topic_names[i] for i in dist.argsort()[::-1] if dist[i] > 0.3]
        results.append(bubble_topics[:2])  # at most 2 topics per bubble
    return results


def build_popcast(title: str, bubbles_raw: list[list[dict]], topic_count: str = "auto", skip_speakers: set[str] | None = None) -> dict:
    """Assemble a CreatePopcastRequest-shaped document.

    topic_count: "auto" (heuristic), "few" (3-5), "many" (6-8)
    skip_speakers: set of speaker names to exclude from bubbles
    """
    if skip_speakers is None:
        skip_speakers = set()

    texts = [join_words(b) for b in bubbles_raw]
    all_keywords = tfidf_keywords(texts)

    # Topic extraction: map topic_count to n_topics
    n_bubbles = len(texts)
    if topic_count == "few":
        n_topics = max(2, min(4, n_bubbles // 5))
    elif topic_count == "many":
        n_topics = max(3, min(7, n_bubbles // 4))
    else:  # "auto" (default)
        n_topics = max(2, min(5, n_bubbles // 5))

    all_topics = lda_topics(texts, all_keywords, n_topics)
    print(f"Extracted {n_topics} topics across {n_bubbles} bubbles")

    # One Speaker per diarization label, numbered in order of first appearance.
    speaker_ids: dict[int, str] = {}
    for words in bubbles_raw:
        label = words[0].get("speaker", 0)
        if label not in speaker_ids:
            speaker_ids[label] = "spk-" + uuid.uuid4().hex[:10]

    bubbles = []
    for words, text, keywords, topics in zip(bubbles_raw, texts, all_keywords, all_topics):
        # Skip bubbles whose speaker is in the skip list
        speaker_id = speaker_ids[words[0].get("speaker", 0)]
        if any(skip_name in text or skip_name in speaker_id for skip_name in skip_speakers):
            continue

        start_ms = round(words[0]["start"] * 1000)
        end_ms = round(words[-1]["end"] * 1000)
        bubbles.append({
            "id": "bbl-" + uuid.uuid4().hex[:12],
            "speakerId": speaker_id,
            "text": text,
            "startOffsetMs": start_ms,
            "durationMs": max(end_ms - start_ms, 1),
            "keywords": keywords,
            "topics": topics,
        })

    speakers = [
        {
            "id": sid,
            "name": f"Speaker {i + 1}",
            "color": SPEAKER_COLORS[i % len(SPEAKER_COLORS)],
        }
        for i, sid in enumerate(speaker_ids.values())
    ]

    return {
        "title": title,
        "source": "converted",
        "speakers": speakers,
        "bubbles": bubbles,
    }


def post_popcast(payload: dict, base_url: str) -> None:
    req = urllib.request.Request(
        base_url.rstrip("/") + "/api/popcasts",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read())
        print(f"Posted popcast {body.get('id')} — {body.get('bubbleCount')} bubbles")
    except OSError as exc:
        fail(f"could not POST to {base_url}: {exc}")


def main() -> None:
    ap = argparse.ArgumentParser(description="Convert audio to a popcast")
    ap.add_argument("input", type=Path, help="Audio file (any ffmpeg-supported format)")
    ap.add_argument("--title", help="Popcast title (default: filename stem)")
    ap.add_argument("--model", default="base", help="Whisper model size (default: base)")
    ap.add_argument("--language", help="ISO code e.g. en, es (default: auto-detect)")
    ap.add_argument("--output", type=Path, help="Directory for the JSON output")
    ap.add_argument("--post", metavar="URL", help="POST result to this API base URL")
    ap.add_argument(
        "--speakers", type=int, metavar="N",
        help="Exact number of speakers (default: detect automatically)",
    )
    ap.add_argument(
        "--no-diarize", action="store_true",
        help="Skip speaker detection; attribute everything to one speaker",
    )
    ap.add_argument(
        "--diarization", choices=["fast", "balanced", "quality"], default="balanced",
        help="Diarization quality (fast/balanced/quality; default: balanced)",
    )
    ap.add_argument(
        "--topic-count", choices=["auto", "few", "many"], default="auto",
        help="Topic extraction strategy (auto/few/many; default: auto)",
    )
    ap.add_argument(
        "--skip-speakers", metavar="JSON",
        help='Skip speaker names from bubbles; JSON list e.g. \'["Music", "Background"]\'',
    )
    args = ap.parse_args()

    if not args.input.is_file():
        fail(f"input not found: {args.input}")
    if args.speakers is not None and args.speakers < 1:
        fail("--speakers must be at least 1")

    title = args.title or args.input.stem

    # Parse skip-speakers list
    skip_speakers: set[str] = set()
    if args.skip_speakers:
        try:
            skip_speakers = set(json.loads(args.skip_speakers))
        except (json.JSONDecodeError, TypeError):
            fail(f"--skip-speakers must be valid JSON: {args.skip_speakers}")

    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "normalized.wav"
        print(f"Normalizing {args.input.name} → 16 kHz mono WAV…")
        normalize_audio(args.input, wav)
        print(f"Transcribing with whisper model '{args.model}'…")
        words = transcribe_words(wav, args.model, args.language)

        if not words:
            fail("no speech detected in audio")

        if args.no_diarize or args.speakers == 1:
            segments = []
        else:
            from diarize import diarize  # deferred: heavy import (torch)

            print(f"Detecting speakers (quality: {args.diarization})…")
            segments = diarize(wav, args.speakers, quality=args.diarization)
        label_words(words, segments)
        fix_turn_orphans(words)

    n_speakers = len({w["speaker"] for w in words})
    print(f"Detected {n_speakers} speaker{'s' if n_speakers != 1 else ''}")

    bubbles_raw = split_bubbles(words)
    payload = build_popcast(title, bubbles_raw, topic_count=args.topic_count, skip_speakers=skip_speakers)
    duration_s = words[-1]["end"]
    print(f"Built {len(payload['bubbles'])} bubbles from {duration_s:.1f}s of audio")

    if args.post:
        post_popcast(payload, args.post)

    if args.output:
        args.output.mkdir(parents=True, exist_ok=True)
        out_path = args.output / f"{args.input.stem}.popcast.json"
        out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False))
        print(f"Wrote {out_path}")
    elif not args.post:
        # Default: print to stdout when neither --output nor --post given
        print(json.dumps(payload, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

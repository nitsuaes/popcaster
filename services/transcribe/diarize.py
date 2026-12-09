"""Speaker diarization: who spoke when.

Two backends, same output — a list of ``{start, end, speaker}`` segments in
seconds with speaker labels ``0..N-1``:

* ``embedding`` (default): the open ``pyannote/wespeaker-voxceleb-resnet34-LM``
  model produces a 256-d voice embedding per sliding window; windows are
  clustered with agglomerative clustering. No HuggingFace token or gated-model
  terms required.
* ``pipeline``: ``pyannote/speaker-diarization-3.1`` — a gated model that
  needs ``HF_TOKEN`` and accepted terms on huggingface.co. Better overlap
  handling and boundaries; used only when ``POPCASTER_DIARIZER=pipeline``.

Whisper's own word timestamps are then matched against these segments in
``transcribe.py``; the diarizer never touches text.
"""

from __future__ import annotations

import os
import warnings
from pathlib import Path

import numpy as np

EMBEDDING_MODEL = "pyannote/wespeaker-voxceleb-resnet34-LM"
PIPELINE_MODEL = "pyannote/speaker-diarization-3.1"

# ── Embedding backend tuning ──────────────────────────────────
# Quality profiles: fast → balanced → quality
# Faster diarization trades accuracy for speed; quality mode runs multiple passes.
DIARIZATION_PROFILES = {
    "fast": {
        "window_s": 2.0,           # coarser windows, fewer embeddings
        "step_s": 1.0,
        "cluster_threshold": 0.75, # more aggressive merging
        "min_window_rms": 0.02,
        "min_turn_s": 1.5,         # ignore very short turns
        "min_cluster_run": 2,      # accept smaller clusters
    },
    "balanced": {
        "window_s": 1.5,
        "step_s": 0.75,
        "cluster_threshold": 0.7,
        "min_window_rms": 0.01,
        "min_turn_s": 1.0,
        "min_cluster_run": 3,
    },
    "quality": {
        "window_s": 1.0,           # finer windows, more accurate
        "step_s": 0.5,
        "cluster_threshold": 0.65, # less aggressive merging
        "min_window_rms": 0.005,
        "min_turn_s": 0.5,         # preserve short turns
        "min_cluster_run": 4,      # require stable clusters
    },
}

WINDOW_S = 1.5           # embedding window; shorter = finer turns, noisier vectors
STEP_S = 0.75            # window hop
CLUSTER_THRESHOLD = 0.7  # cosine distance; raise to merge more, lower to split more
MIN_WINDOW_RMS = 0.01    # windows quieter than this are silence and get no label
MIN_TURN_S = 1.0         # speaker turns shorter than this are absorbed by a neighbour
MIN_CLUSTER_RUN = 3      # a real voice spans ≥3 consecutive windows somewhere
MAX_AUTO_SPEAKERS = 8    # safety cap when the speaker count is not given


def _device() -> str:
    import torch

    return "mps" if torch.backends.mps.is_available() else "cpu"


def _read_wav_mono(wav_path: Path) -> tuple[np.ndarray, int]:
    """Read the normalised 16-bit PCM WAV that transcribe.py always produces."""
    import wave

    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        channels = wf.getnchannels()
        width = wf.getsampwidth()
        raw = wf.readframes(wf.getnframes())
    if width != 2:
        raise ValueError(f"expected 16-bit PCM WAV, got {width * 8}-bit")
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return samples, sr


def _window_rms(samples: np.ndarray, sr: int, start_s: float, dur_s: float) -> float:
    a = int(start_s * sr)
    b = min(int((start_s + dur_s) * sr), len(samples))
    if b <= a:
        return 0.0
    chunk = samples[a:b]
    return float(np.sqrt(np.mean(chunk * chunk)))


def _max_run(mask: np.ndarray) -> int:
    """Longest run of consecutive True values."""
    best = cur = 0
    for flag in mask:
        cur = cur + 1 if flag else 0
        best = max(best, cur)
    return best


def _cluster(embeddings: np.ndarray, num_speakers: int | None) -> np.ndarray:
    """Agglomerative clustering on L2-normalised embeddings (cosine distance).

    ``embeddings`` must be in temporal order — the artifact filter below relies
    on it.
    """
    from sklearn.cluster import AgglomerativeClustering

    if len(embeddings) == 1:
        return np.zeros(1, dtype=int)

    normed = embeddings / np.linalg.norm(embeddings, axis=1, keepdims=True)
    if num_speakers is not None:
        n = max(1, min(num_speakers, len(normed)))
        model = AgglomerativeClustering(n_clusters=n, metric="cosine", linkage="average")
    else:
        model = AgglomerativeClustering(
            n_clusters=None,
            distance_threshold=CLUSTER_THRESHOLD,
            metric="cosine",
            linkage="average",
        )
    labels = model.fit_predict(normed)

    def collapse(victim: int) -> None:
        """Reassign cluster ``victim`` to its nearest remaining centroid."""
        others = [lab for lab in set(labels) if lab != victim]
        src = normed[labels == victim].mean(axis=0)
        centroids = {lab: normed[labels == lab].mean(axis=0) for lab in others}
        nearest = max(centroids, key=lambda lab: float(np.dot(src, centroids[lab])))
        labels[labels == victim] = nearest

    if num_speakers is None:
        # Windows that straddle a turn boundary blend two voices and tend to
        # cluster with *each other* rather than with either speaker. The tell:
        # such a cluster is scattered — it never covers consecutive windows.
        # A real voice holds the floor for at least a couple of hops.
        for lab in sorted(set(labels)):
            if len(set(labels)) > 1 and _max_run(labels == lab) < MIN_CLUSTER_RUN:
                collapse(lab)
        # Unbounded clustering can explode on noisy audio; keep merging the
        # smallest cluster until we're under the cap.
        while len(set(labels)) > MAX_AUTO_SPEAKERS:
            counts = {lab: int((labels == lab).sum()) for lab in set(labels)}
            collapse(min(counts, key=counts.get))

    return labels


def _relabel_by_first_appearance(labels: list[int]) -> list[int]:
    """Renumber so the first voice heard is speaker 0, the next new voice 1, …"""
    mapping: dict[int, int] = {}
    out = []
    for lab in labels:
        if lab not in mapping:
            mapping[lab] = len(mapping)
        out.append(mapping[lab])
    return out


def _windows_to_segments(
    starts: list[float], labels: list[int], window_s: float, step_s: float
) -> list[dict]:
    """Collapse per-window labels into contiguous speaker turns."""
    segments: list[dict] = []
    for start, lab in zip(starts, labels):
        end = start + window_s
        if segments and segments[-1]["speaker"] == lab and start - segments[-1]["end"] <= step_s:
            segments[-1]["end"] = end
        else:
            segments.append({"start": start, "end": end, "speaker": lab})

    # Trim window overlap so adjacent turns meet at a single boundary.
    for prev, nxt in zip(segments, segments[1:]):
        if prev["end"] > nxt["start"]:
            mid = (prev["end"] + nxt["start"]) / 2
            prev["end"] = mid
            nxt["start"] = mid

    # Absorb micro-turns: a lone short window flagged as another voice is far
    # more likely to be a clustering wobble than a real interjection.
    cleaned: list[dict] = []
    for seg in segments:
        if cleaned and seg["end"] - seg["start"] < MIN_TURN_S:
            cleaned[-1]["end"] = seg["end"]
        else:
            cleaned.append(seg)
    merged: list[dict] = []
    for seg in cleaned:
        if merged and merged[-1]["speaker"] == seg["speaker"]:
            merged[-1]["end"] = seg["end"]
        else:
            merged.append(seg)
    return merged


def diarize_embeddings(wav_path: Path, num_speakers: int | None = None) -> list[dict]:
    """Open-model diarization: sliding-window embeddings + clustering."""
    import torch
    from pyannote.audio import Inference, Model

    warnings.filterwarnings("ignore")
    samples, sr = _read_wav_mono(wav_path)

    model = Model.from_pretrained(EMBEDDING_MODEL)
    device = _device()
    inference = Inference(model, window="sliding", duration=WINDOW_S, step=STEP_S)
    inference.to(torch.device(device))
    feature = inference(str(wav_path))

    starts: list[float] = []
    vectors: list[np.ndarray] = []
    for i, vec in enumerate(feature.data):
        start = feature.sliding_window[i].start
        if np.isnan(vec).any():
            continue
        if _window_rms(samples, sr, start, WINDOW_S) < MIN_WINDOW_RMS:
            continue  # silence: embedding is meaningless
        starts.append(float(start))
        vectors.append(np.asarray(vec, dtype=np.float32))

    if not vectors:
        return []

    labels = _cluster(np.stack(vectors), num_speakers)
    labels = _relabel_by_first_appearance([int(x) for x in labels])
    return _windows_to_segments(starts, labels, WINDOW_S, STEP_S)


def diarize_pipeline(wav_path: Path, num_speakers: int | None = None) -> list[dict]:
    """Gated pyannote pipeline. Requires HF_TOKEN with accepted model terms."""
    import torch
    from pyannote.audio import Pipeline

    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    pipeline = Pipeline.from_pretrained(PIPELINE_MODEL, use_auth_token=token)
    if pipeline is None:
        raise RuntimeError(
            f"could not load {PIPELINE_MODEL}; accept its terms on huggingface.co "
            "and set HF_TOKEN"
        )
    pipeline.to(torch.device(_device()))
    kwargs = {"num_speakers": num_speakers} if num_speakers else {}
    annotation = pipeline(str(wav_path), **kwargs)

    raw_labels: list[str] = []
    turns: list[tuple[float, float, str]] = []
    for turn, _, label in annotation.itertracks(yield_label=True):
        turns.append((turn.start, turn.end, label))
        raw_labels.append(label)
    order = {lab: i for i, lab in enumerate(dict.fromkeys(raw_labels))}
    return [{"start": s, "end": e, "speaker": order[lab]} for s, e, lab in turns]


def diarize(wav_path: Path, num_speakers: int | None = None, quality: str = "balanced") -> list[dict]:
    """Diarize audio with configurable quality.

    quality: "fast" (low CPU), "balanced" (default), or "quality" (high CPU)
    """
    global WINDOW_S, STEP_S, CLUSTER_THRESHOLD, MIN_WINDOW_RMS, MIN_TURN_S, MIN_CLUSTER_RUN

    if quality not in DIARIZATION_PROFILES:
        quality = "balanced"

    profile = DIARIZATION_PROFILES[quality]
    WINDOW_S = profile["window_s"]
    STEP_S = profile["step_s"]
    CLUSTER_THRESHOLD = profile["cluster_threshold"]
    MIN_WINDOW_RMS = profile["min_window_rms"]
    MIN_TURN_S = profile["min_turn_s"]
    MIN_CLUSTER_RUN = profile["min_cluster_run"]

    backend = os.environ.get("POPCASTER_DIARIZER", "embedding").lower()
    if backend == "pipeline":
        return diarize_pipeline(wav_path, num_speakers)
    return diarize_embeddings(wav_path, num_speakers)


def label_words(words: list[dict], segments: list[dict]) -> None:
    """Attach ``speaker`` to each word by midpoint lookup; mutates in place.

    Words that fall between turns (e.g. the diarizer trimmed a boundary a hair
    early) inherit the nearest turn so no word is left unattributed.
    """
    if not segments:
        for w in words:
            w["speaker"] = 0
        return

    for w in words:
        mid = (w["start"] + w["end"]) / 2
        hit = next((s for s in segments if s["start"] <= mid < s["end"]), None)
        if hit is None:
            hit = min(segments, key=lambda s: min(abs(s["start"] - mid), abs(s["end"] - mid)))
        w["speaker"] = hit["speaker"]

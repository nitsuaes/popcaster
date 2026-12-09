# popcaster-transcribe

Convert any audio file into a popcast: timestamped, keyword-tagged bubbles ready
for the Popcaster API.

## Supported input formats

Anything ffmpeg can decode. Verified common formats:

| Container | Notes |
|---|---|
| MP3 | Podcasts, most common |
| WAV | PCM and float variants |
| M4A / AAC | iPhone voice memos, Apple exports |
| FLAC | Lossless |
| OGG / Opus | Open formats |
| AIFF | macOS `say` output, older recordings |
| WMA | Legacy Windows |

The file is normalized to 16 kHz mono WAV before transcription, so the source
format has no effect on the model.

## Requirements

- `ffmpeg` on PATH (`brew install ffmpeg`)
- `uv` (`brew install uv`)
- First run downloads the whisper model from HuggingFace (base ≈ 150 MB)

## Usage

```sh
# Transcribe to JSON (no API call)
uv run transcribe.py episode.mp3 --title "My Episode" --output out/

# Transcribe and POST to a running API
uv run transcribe.py episode.m4a --title "My Episode" --post http://localhost:3000

# Bigger model = better accuracy, slower
uv run transcribe.py episode.wav --model small --title "Important Interview"

# Force exactly N speakers (auto-detect works for most cases)
uv run transcribe.py interview.wav --speakers 2 --title "Interview"

# Skip speaker detection entirely
uv run transcribe.py monologue.wav --no-diarize --title "Solo"
```

Models: `tiny` (fastest), `base` (default), `small`, `medium`, `large-v3` (best).

## Output

A JSON file shaped as a `CreatePopcastRequest` (title, speakers with colors,
bubbles with start/duration in ms, TF-IDF keywords). With `--post`, the API's
response (including the new popcast ID) is printed instead.

## Segmentation rules

Bubbles are built from whisper word timestamps, now respecting speaker turns:

- A **speaker turn** starts a new bubble (diarized via open WeSpeaker embeddings)
- A pause longer than 0.4 s starts a new bubble
- Sentence-final punctuation ends a bubble once it's ≥ 2 s long
- Past 7 s, a clause boundary (comma, semicolon, colon) splits the bubble
- Hard cap of 20 s per bubble (split at the next word boundary)
- Fragments under 1 s (≤ 2 words) merge into the previous bubble when continuous
  and from the same speaker

Note: whisper's punctuation is unreliable on flat or synthetic speech, so the
pause rule does most of the work. Bubble quality improves with larger models.

## Speaker diarization

Diarization uses the open-source [WeSpeaker VoxCeleb ResNet34](https://huggingface.co/pyannote/wespeaker-voxceleb-resnet34-LM)
embedding model — **no HuggingFace token required**. Sliding windows (1.5 s,
0.75 s step) produce voice embeddings that are agglomeratively clustered;
turn-boundary artifacts (scattered clusters with no consecutive windows) are
automatically folded back into the nearest real speaker.

### How it works

1. The normalized WAV is fed through the embedding model → one 256-d vector per window.
2. Windows are L2-normalised and clustered with cosine distance (threshold 0.7).
3. Scattered clusters (no run of ≥ 3 consecutive windows) are merged into their
   nearest centroid — these are almost always turn-boundary artifacts where two
   voices blend in a single window.
4. Whisper word timestamps are matched against the resulting speaker segments by
   midpoint lookup. Words near turn boundaries whose sentence-opening words belong
   to the incoming speaker are re-assigned (the "orphan fix").
5. Speaker changes become bubble boundaries during segmentation.

### Tuning knobs (in `diarize.py`)

| Constant | Default | Effect |
|---|---|---|
| `WINDOW_S` | 1.5 | Embedding window duration |
| `STEP_S` | 0.75 | Window hop |
| `CLUSTER_THRESHOLD` | 0.7 | Cosine distance threshold |
| `MIN_CLUSTER_RUN` | 3 | Min consecutive windows for a cluster to survive |
| `MIN_TURN_S` | 1.0 | Turns shorter than this are absorbed |
| `MAX_AUTO_SPEAKERS` | 8 | Safety cap on auto-detected count |

### Gated pipeline fallback

Set `POPCASTER_DIARIZER=pipeline` and provide an `HF_TOKEN` with accepted terms
on `pyannote/speaker-diarization-3.1` for the full gated pyannote pipeline.
This handles overlapping speech better but requires a HuggingFace account.

## Roadmap

- **Topic extraction** — currently keyword-only (TF-IDF)
- **API upload endpoint** — subprocess this script from the Hono API so the web
  UI's drop zone works end-to-end

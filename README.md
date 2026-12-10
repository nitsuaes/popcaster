# Popcaster

Non-linear podcast player — think [Pop-Up Video](https://en.wikipedia.org/wiki/Pop-Up_Video), but for any audio.

Upload or record an episode and every utterance becomes a **bubble** rendered chat-style, timestamp-ordered by default. Filter by speaker, topic, or keyword; play individual bubbles or auto-play through any order; pop (remove) bubbles when you've heard them unless pinned. Configurations are saveable and shareable. Export as text or aggregated audio. Installable as a PWA.

## Stack

| Layer | Technology |
|---|---|
| **API** | Hono on @hono/node-server · Bun SQLite (WAL) |
| **Web** | React 19 · TypeScript · Vite · Vite PWA · Biome |
| **Shared types** | `@popcaster/shared` (monorepo workspace) |
| **Transcription** | Python uv · faster-whisper · pyannote diarization · sklearn LDA |

```
packages/
├── shared/          # shared TypeScript types & utilities
└── web/             # React SPA (Vite + PWA)
services/
└── transcribe/      # audio → popcast pipeline (Python)
```

## Quick start

### Prerequisites

- [Bun](https://bun.sh/) ≥ 1.2
- [ffmpeg](https://ffmpeg.org/) (`brew install ffmpeg`) — for transcription
- [uv](https://docs.astral.sh/uv/) (`brew install uv`) — for transcription

### Run everything locally

```sh
# Install JS dependencies
bun install

# Start API (hot-reloaded on :3000)
bun run dev:api

# In another terminal, start the web app (dev server on :5173)
bun run dev:web
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` requests to the running Hono instance.

### Build for production

```sh
bun run build
```

Outputs a static site in `packages/web/dist/` and a bundled API binary in `services/api/dist/`.

## Features

### Upload & convert

Drop any audio file (mp3, wav, m4a, flac, ogg, aiff, wma) into the library. The transcription pipeline normalises it to 16 kHz mono WAV, runs whisper with word-level timestamps, detects speakers via open WeSpeaker embeddings, segments utterances into bubbles, extracts TF-IDF keywords, and assigns LDA-derived topic labels.

Configure diarization quality (`fast` / `balanced` / `quality`), topic count strategy (`auto` / `few` / `many`), and skip-speaker filters before submitting.

### Bubble viewer

- **Sort** by timestamp, speaker, topic, or keyword
- **Filter** by speaker toggle, topic toggle, or blocklist keywords
- **Play** individual bubbles (speech synthesis) or auto-play through the filtered stream
- **Pin** bubbles to keep them visible after playing
- **Pop** (delete) played bubbles; restore popped ones from the toolbar
- **Keyboard shortcuts** — see below

### Save & share configurations

Save your filter/sort settings as named configs and load them later. Export configs as a portable JSON bundle (speaker rules remapped by name across popcasts) and import them into other episodes.

### Edit metadata

Rename a popcast, edit its description, or rename/recolor speakers directly from the detail page or library card. Speaker ids are never changed — bubble references stay intact.

### Export

- **Text** — full transcript with timestamps, speakers, keywords, and topics
- **Audio** — aggregated audio slice of all visible bubbles
- **Configs** — portable JSON bundle of saved configurations

### PWA

Install Popcaster from the browser bar (Chrome/Safari) or the "Install" button in the header. Works offline once loaded; the service worker caches the shell.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `?` | Toggle shortcut cheat sheet |
| `j` / `↓` | Move focus down one bubble |
| `k` / `↑` | Move focus up one bubble |
| `Space` / `Enter` | Play focused bubble (or play-all if none focused) |
| `a` | Auto-play from focused position |
| `p` | Pin/unpin focused bubble |
| `x` | Pop (remove) focused bubble |
| `r` | Restore popped bubbles |
| `s` | Open save-config dialog |

Shortcuts ignore modifier keys, typing fields, native controls, and open modals.

## API

The Hono API runs on port 3000. Key endpoints:

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/popcasts` | Create a new popcast (CreatePopcastRequest JSON) |
| `GET` | `/api/popcasts` | List all popcasts |
| `GET` | `/api/popcasts/:id` | Get a single popcast |
| `PATCH` | `/api/popcasts/:id` | Update title, description, speakers, or configs |
| `DELETE` | `/api/popcasts/:id` | Delete a popcast and its uploaded audio |
| `POST` | `/api/transcribe` | Queue a transcription job (multipart upload) |
| `GET` | `/api/jobs/:id` | Check transcription job status |
| `GET` | `/api/audio/:id/slice` | Stream an audio slice for a specific bubble |

See `services/api/src/index.ts` for the full route table and request/response schemas.

## Development

```sh
# Type-check all packages
bun run typecheck

# Run tests
bun test

# Lint & format
bun run lint
```

Biome has ~70 pre-existing errors on the baseline; `lint-staged` applies fixes on commit.

## License

MIT

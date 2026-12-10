# Popcaster

Non-linear podcast player — think [Pop-Up Video](https://en.wikipedia.org/wiki/Pop-Up_Video), but for any audio.

Upload or record an episode and every utterance becomes a **bubble** rendered chat-style, timestamp-ordered by default. Filter by speaker, topic, or keyword; play individual bubbles or auto-play through any order; pop (remove) bubbles when you've heard them unless pinned. Configurations are saveable and shareable. Export as text or aggregated audio. Installable as a PWA.

## Contents

- [Stack](#stack)
- [Getting started (first-time / non-developer guide)](#getting-started)
  - [Step 1 — Open a terminal](#step-1--open-a-terminal)
  - [Step 2 — Install the prerequisites](#step-2--install-the-prerequisites)
  - [Step 3 — Get the Popcaster folder](#step-3--get-the-popcaster-folder)
  - [Step 4 — Install and run](#step-4--install-and-run)
  - [Step 5 — Open the app](#step-5--open-the-app)
  - [Troubleshooting](#troubleshooting)
- [Using Popcaster (in-app guide)](#using-popcaster)
- [Quick start (for developers)](#quick-start-for-developers)
  - [Prerequisites](#prerequisites)
  - [Run everything locally](#run-everything-locally)
  - [Build for production](#build-for-production)
- [Features](#features)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [API](#api)
- [Development](#development)
- [Localization](#localization)
- [License](#license)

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

## Getting started

Popcaster runs locally on your own computer. You'll use a **terminal** — a window
where you type commands — to start it. Never used one? No problem. Follow along
and copy each command exactly; you don't need to understand what they do.

> **What you'll need**
> - **Bun** — runs the app. *Required.*
> - **ffmpeg** and **uv** — only needed to turn audio into bubbles (transcription).
>   If you just want to browse and play popcasts that already exist, you can skip these.

### Step 1 — Open a terminal

| System | How to open it |
|---|---|
| **macOS** | Press `Cmd + Space`, type **Terminal**, press `Enter`. (Or: Finder → Applications → Utilities → Terminal.) |
| **Windows** | Right-click the **Start** button (or press `Win + X`) and choose **Terminal** or **PowerShell**. (Or press `Win + R`, type `powershell`, press `Enter`.) |
| **Linux** | Press `Ctrl + Alt + T`. (Or find **Terminal** in your applications menu.) |

A window with a text prompt appears. You'll paste a command, then press `Enter`.
Wait for it to finish (the prompt comes back) before typing the next one.

### Step 2 — Install the prerequisites

Copy the line(s) for your system into the terminal and press `Enter`.

**Bun** (required):
- macOS / Linux: `curl -fsSL https://bun.sh/install | bash`
- Windows (PowerShell): `powershell -c "irm bun.sh/install.ps1 | iex"`
- Any OS that already has Node.js: `npm install -g bun`

**ffmpeg** (only for transcription):
- macOS: `brew install ffmpeg`
- Windows: `winget install ffmpeg`
- Linux (Debian/Ubuntu): `sudo apt install ffmpeg` · (Fedora): `sudo dnf install ffmpeg`

**uv** (only for transcription):
- macOS / Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`
- Windows (PowerShell): `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`

> **After installing, close the terminal and open a new one.** A fresh terminal
> is what lets it find the tools you just added. Check Bun with `bun --version` —
> it should print a version number like `1.2.19`.

### Step 3 — Get the Popcaster folder

If you don't have the code yet, either:
- **Download** it from GitHub: click the green **Code** button → *Download ZIP*,
  unzip it, and note where the `popcaster` folder ended up (e.g. your Downloads); or
- **Clone** it (if you have git): `git clone https://github.com/nitsuaes/popcaster.git`

Now tell the terminal to work inside that folder using `cd` ("change directory"):

```sh
cd path/to/popcaster
```

Tip: type `cd ` (with a space at the end), then **drag the folder** into the
terminal window — it fills in the correct path for you. Press `Enter`.

### Step 4 — Install and run

```sh
# Install the app's dependencies. Only needed the first time (or after updates).
bun install
```

Popcaster has two parts, and both need to stay running. Open a **second terminal**
(repeat Step 1, then `cd` into the folder again), and run one command in each:

```sh
# Terminal 1 — the backend (stores your popcasts). Leave this window open.
bun run dev:api

# Terminal 2 — the web app. Leave this window open too.
bun run dev:web
```

### Step 5 — Open the app

In your web browser, go to **http://localhost:5173**. That's it — you're in.

- To **stop** Popcaster, click each terminal window and press `Ctrl + C`.
- To **start it again** next time, open two terminals, `cd` into the folder in
  each, and run the two `bun run dev:…` commands again. You don't need to
  reinstall anything.

### Troubleshooting

- **`command not found: bun`** — Bun isn't installed, or you kept using the *old*
  terminal after installing. Close it, open a brand-new one, and try again.
- **`address already in use`** (or the port is busy) — Popcaster is probably
  already running in another terminal. Close the old one, or restart your computer.
- **Transcription fails or never finishes** — make sure `ffmpeg` and `uv` are
  installed (Step 2), open a new terminal, and try again.
- **Blank page at localhost:5173** — check that the `bun run dev:web` terminal is
  still open and printed a URL. If it showed an error, run `bun install` once more.

---

## Using Popcaster

Once the app is open in your browser:

1. **Upload an episode** — click **New Popcast** and drag in any audio file
   (mp3, m4a, wav, etc.), or record straight from your microphone.
2. **Wait for processing** — the app analyzes the audio and turns it into
   timestamped bubbles.
3. **Browse your library** — all your episodes appear on the home screen.
4. **Play and explore** — click any bubble to play it, filter by speaker or topic,
   pin important moments, and pop (hide) bubbles once you've heard them.

### Tips

- **Search** — type in the sidebar to filter your library instantly (press `l` to jump there).
- **Keyboard shortcuts** — press `?` anytime for the cheat sheet.
- **Save your view** — after filtering/sorting how you like it, open **⚙️ Filters**
  and choose **Save current view as config**. You can export configs and import
  them into other episodes.
- **Change language** — use the language menu in the top-right of the header.
- **Install as an app** — click the install icon in your browser's address bar to
  add Popcaster to your dock or desktop.

---

## Quick start (for developers)

### Prerequisites

- [Bun](https://bun.sh/) ≥ 1.2
- [ffmpeg](https://ffmpeg.org/) — for transcription
- [uv](https://docs.astral.sh/uv/) — for transcription

### Run everything locally

```sh
bun install
bun run dev:api   # Hono API on :3000 (hot-reloaded)
bun run dev:web   # Vite dev server on :5173 (proxies /api to :3000)
```

Open `http://localhost:5173`.

### Build for production

```sh
bun run build
```

Outputs a static site in `packages/web/dist/` and a bundled API binary in `services/api/dist/`.

To test the built output locally:

```sh
bun run preview   # serves packages/web/dist/ on port 3000
```

Open **http://localhost:3000**. If you also want the API, start it in another terminal:

```sh
cd services/api && bun run dist/index.js
```

The web app will proxy `/api` requests to the backend automatically.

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

## Localization

The UI is internationalized with [react-intl](https://formatjs.github.io/docs/react-intl/)
and ships with **English** and **Spanish**. On first load it picks your browser's
language automatically; you can override it any time with the **language menu** in
the header (top-right), and the choice is remembered.

- **Strings** live in `packages/web/src/i18n/messages/<locale>.ts`. `en.ts` is the
  source of truth; every other locale is typed against it (`Record<MessageKey, string>`),
  so a missing or misspelled key fails the build.
- **Detection & switching** live in `packages/web/src/i18n/index.tsx`
  (`LocaleProvider`, `useLocale`, `useT`, `LanguageSwitcher`). The provider wraps
  the app in `main.tsx` and keeps `<html lang>` in sync.
- Components translate with the typed helper: `const t = useT(); t("home.library")`.
  Any untranslated key falls back to its English `defaultMessage`, so partial
  catalogs are safe to ship.

### Adding a language

1. Create `packages/web/src/i18n/messages/<code>.ts` exporting a
   `Record<MessageKey, string>` — copy `es.ts` as a template and translate the values.
2. Add an entry to `SUPPORTED_LOCALES` in `i18n/index.tsx`.

That's it — the switcher and auto-detection pick it up automatically. To contribute
a translation, copy `es.ts`, translate it, and open a PR.

## License

MIT

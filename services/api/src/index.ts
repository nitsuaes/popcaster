import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { logger } from "hono/logger";
import { cors } from "hono/cors";
import { prettyJSON } from "hono/pretty-json";
import { insertPopcast, getPopcast, listPopcasts, deletePopcast, updatePopcastConfigs, updatePopcastMeta, closeDb, insertJob, updateJobStatus, getJob, getStaleJobs, isAudioReferenced, deleteJobsForPopcast } from "./db/index.js";
import type { CreatePopcastRequest, Speaker } from "@popcaster/shared";
import { SCHEMA_VERSION } from "@popcaster/shared";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { spawn } from "node:child_process";
import { nanoid } from "nanoid";

// ── Job store (DB-backed with in-memory cache) ────────────
interface Job {
  id: string;
  filename: string;
  filePath: string;
  title: string;
  status: "pending" | "processing" | "done" | "error";
  popcastId?: string;
  error?: string;
  createdAt: string;
}
const jobs = new Map<string, Job>();
// import.meta.dir = services/api/src → one level up is services/api
const UPLOADS_DIR = process.env.POPCASTER_UPLOADS ?? path.resolve(import.meta.dir, "../uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Recover in-flight jobs from the last server shutdown
for (const row of getStaleJobs()) {
  updateJobStatus(row.id, "error", null, "server restarted while job was in progress");
  jobs.set(row.id, {
    id: row.id,
    filename: row.filename,
    filePath: row.file_path,
    title: row.title,
    status: "error",
    error: "server restarted while job was in progress",
    createdAt: row.created_at,
  });
  console.log(`[Job ${row.id}] Marked as error (stale from previous run)`);
}

const app = new Hono();

// Middleware
app.use("*", logger());
app.use("*", cors());
app.use("*", prettyJSON());

// Health check
app.get("/health", (c) => c.json({ status: "ok", timestamp: new Date().toISOString() }));

// ── Popcast CRUD (mounted at /api/popcasts) ──────────────

// GET /api/popcasts
app.get("/api/popcasts", (c) => {
  const source = c.req.query("source");
  const limit = c.req.query("limit") ? parseInt(c.req.query("limit")!, 10) : undefined;
  const offset = c.req.query("offset") ? parseInt(c.req.query("offset")!, 10) : undefined;
  const popcasts = listPopcasts({ source, limit, offset });
  return c.json(popcasts);
});

// POST /api/popcasts
app.post("/api/popcasts", async (c) => {
  const body = (await c.req.json()) as CreatePopcastRequest;
  if (!body.title || !body.bubbles?.length) {
    return c.json({ error: "title and bubbles are required" }, 400);
  }
  const popcast = insertPopcast({
    title: body.title,
    description: body.description,
    source: body.source,
    schemaVersion: SCHEMA_VERSION,
    audioUrl: body.audioUrl,
    speakers: body.speakers ?? [],
    bubbles: body.bubbles,
    configs: body.configs ?? [],
    defaultConfigId: body.defaultConfigId,
  });
  return c.json({
    id: popcast.id,
    title: popcast.title,
    bubbleCount: popcast.bubbles.length,
    speakerCount: popcast.speakers.length,
    createdAt: popcast.createdAt,
  }, 201);
});

// GET /api/popcasts/:id
app.get("/api/popcasts/:id", (c) => {
  const popcast = getPopcast(c.req.param("id"));
  if (!popcast) return c.json({ error: "not found" }, 404);
  return c.json(popcast);
});

// DELETE /api/popcasts/:id
// Also removes the uploaded audio file when no other popcast references it.
app.delete("/api/popcasts/:id", (c) => {
  const popcast = getPopcast(c.req.param("id"));
  if (!popcast) return c.json({ error: "not found" }, 404);

  deletePopcast(popcast.id);
  deleteJobsForPopcast(popcast.id);

  let removedAudio = false;
  if (popcast.audioUrl && !isAudioReferenced(popcast.audioUrl)) {
    const filePath = path.resolve(UPLOADS_DIR, popcast.audioUrl);
    // Only unlink inside the uploads dir (audioUrl is user-settable via POST)
    const insideUploads = filePath === UPLOADS_DIR || filePath.startsWith(UPLOADS_DIR + path.sep);
    if (insideUploads && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
        removedAudio = true;
      } catch (err) {
        console.error(`[Delete ${popcast.id}] could not remove audio file:`, err);
      }
    }
  }

  return c.json({ success: true, removedAudio });
});

// PATCH /api/popcasts/:id — update configs
const TITLE_MAX = 200;
const DESCRIPTION_MAX = 1000;
const SPEAKER_NAME_MAX = 60;
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Apply speaker edits. Rename/recolor only — the ids must match the existing
 * set exactly, because every bubble references its speaker by id.
 */
function mergeSpeakerEdits(
  existing: Speaker[],
  incoming: unknown
): { ok: true; speakers: Speaker[] } | { ok: false; error: string } {
  if (!Array.isArray(incoming)) return { ok: false, error: "speakers must be an array" };
  if (incoming.length !== existing.length) {
    return { ok: false, error: "speakers must list every speaker exactly once" };
  }

  const byId = new Map(existing.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const speakers: Speaker[] = [];

  for (const raw of incoming) {
    if (typeof raw !== "object" || raw === null) {
      return { ok: false, error: "each speaker must be an object" };
    }
    const s = raw as Partial<Speaker>;
    if (typeof s.id !== "string" || !byId.has(s.id)) {
      return { ok: false, error: "unknown speaker id" };
    }
    if (seen.has(s.id)) return { ok: false, error: "duplicate speaker id" };
    seen.add(s.id);

    const name = typeof s.name === "string" ? s.name.trim() : "";
    if (!name) return { ok: false, error: "speaker names cannot be empty" };
    if (name.length > SPEAKER_NAME_MAX) {
      return { ok: false, error: `speaker names must be ${SPEAKER_NAME_MAX} characters or fewer` };
    }
    if (s.color !== undefined && s.color !== null && !HEX_COLOR.test(String(s.color))) {
      return { ok: false, error: "speaker colors must be hex, e.g. #10b981" };
    }

    speakers.push({
      ...byId.get(s.id)!,
      name,
      ...(s.color ? { color: String(s.color) } : {}),
    });
  }

  return { ok: true, speakers };
}

app.patch("/api/popcasts/:id", async (c) => {
  const popcast = getPopcast(c.req.param("id"));
  if (!popcast) return c.json({ error: "not found" }, 404);

  const body = await c.req.json().catch(() => null);
  if (body === null || typeof body !== "object") {
    return c.json({ error: "expected a JSON object" }, 400);
  }

  let updated = popcast;

  // ── saved configs ───────────────────────────────────────
  if (body.configs !== undefined) {
    if (!Array.isArray(body.configs)) {
      return c.json({ error: "configs must be an array" }, 400);
    }
    const defaultConfigId = body.defaultConfigId ?? popcast.defaultConfigId;
    const afterConfigs = updatePopcastConfigs(popcast.id, body.configs, defaultConfigId);
    if (!afterConfigs) return c.json({ error: "update failed" }, 500);
    updated = afterConfigs;
  }

  // ── metadata: title, description, speaker names + colors ─
  const touchesMeta =
    body.title !== undefined || body.description !== undefined || body.speakers !== undefined;

  if (touchesMeta) {
    const patch: { title?: string; description?: string | null; speakers?: Speaker[] } = {};

    if (body.title !== undefined) {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title) return c.json({ error: "title cannot be empty" }, 400);
      if (title.length > TITLE_MAX) {
        return c.json({ error: `title must be ${TITLE_MAX} characters or fewer` }, 400);
      }
      patch.title = title;
    }

    if (body.description !== undefined) {
      const description =
        body.description === null ? "" : String(body.description ?? "").trim();
      if (description.length > DESCRIPTION_MAX) {
        return c.json({ error: `description must be ${DESCRIPTION_MAX} characters or fewer` }, 400);
      }
      patch.description = description || null;
    }

    if (body.speakers !== undefined) {
      const merged = mergeSpeakerEdits(updated.speakers, body.speakers);
      if (!merged.ok) return c.json({ error: merged.error }, 400);
      patch.speakers = merged.speakers;
    }

    const afterMeta = updatePopcastMeta(popcast.id, patch);
    if (!afterMeta) return c.json({ error: "update failed" }, 500);
    updated = afterMeta;
  }

  return c.json(updated);
});

// ── Audio Upload & Transcription Jobs ─────────────────────

// POST /api/upload (multipart form)
app.post("/api/upload", async (c) => {
  const formData = await c.req.formData();
  const file = formData.get("file");
  const title = formData.get("title")?.toString() ?? "Untitled";
  const diarization = formData.get("diarization")?.toString() ?? "balanced";
  const topicCount = formData.get("topicCount")?.toString() ?? "auto";
  const skipSpeakersJson = formData.get("skipSpeakers")?.toString() ?? "[]";
  let skipSpeakers: string[] = [];
  try {
    skipSpeakers = JSON.parse(skipSpeakersJson);
  } catch {
    // ignore malformed JSON
  }

  if (!file || !(file instanceof File)) {
    return c.json({ error: "no audio file provided" }, 400);
  }

  // Validate basic format (webm/mp4: browser MediaRecorder output)
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowed = ["mp3", "wav", "m4a", "flac", "ogg", "aac", "aiff", "wma", "webm", "mp4"];
  if (!allowed.includes(ext)) {
    return c.json({ error: `unsupported format .${ext}` }, 400);
  }

  const jobId = nanoid();
  const filePath = path.join(UPLOADS_DIR, `${jobId}.${ext}`);

  const bytes = await file.arrayBuffer();
  fs.writeFileSync(filePath, Buffer.from(bytes));

  const job: Job = {
    id: jobId,
    filename: file.name,
    filePath,
    title,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  jobs.set(jobId, job);
  insertJob(jobId, file.name, filePath, title);

  // Queue for processing — pass transcription settings along
  processJob(jobId, { diarization, topicCount, skipSpeakers });

  return c.json({ jobId, title: job.title, filename: file.name }, 201);
});

// GET /api/jobs/:id
app.get("/api/jobs/:id", (c) => {
  let job = jobs.get(c.req.param("id"));
  if (!job) {
    // Fallback to DB for jobs created by other server instances
    const row = getJob(c.req.param("id"));
    if (!row) return c.json({ error: "not found" }, 404);
    job = {
      id: row.id,
      filename: row.filename,
      filePath: row.file_path,
      title: row.title,
      status: row.status as Job["status"],
      popcastId: row.popcast_id ?? undefined,
      error: row.error ?? undefined,
      createdAt: row.created_at,
    };
    jobs.set(row.id, job);
  }
  return c.json({
    id: job.id,
    status: job.status,
    title: job.title,
    filename: job.filename,
    popcastId: job.popcastId,
    error: job.error,
  });
});

// POST /api/jobs/:id/process (manual trigger; auto-called on upload)
app.post("/api/jobs/:id/process", (c, next) => {
  const jobId = c.req.param("id");
  const job = jobs.get(jobId);
  if (!job) return c.json({ error: "not found" }, 404);
  if (job.status !== "pending") {
    return c.json({ error: "already processing or done" }, 400);
  }
  processJob(jobId);
  return c.json({ message: "processing started" });
});

// ── Export endpoints ───────────────────────────────────────

// GET /api/popcasts/:id/export/text
app.get("/api/popcasts/:id/export/text", (c) => {
  const popcast = getPopcast(c.req.param("id"));
  if (!popcast) return c.json({ error: "not found" }, 404);

  const lines = [
    `# ${popcast.title}`,
    ``,
    ...popcast.bubbles.map((b) => {
      const mins = Math.floor(b.startOffsetMs / 60000);
      const secs = Math.floor((b.startOffsetMs % 60000) / 1000);
      const ms = b.startOffsetMs % 1000;
      return `[${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(3, "0")}] ${b.text}`;
    }),
  ];

  return c.text(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
});

// POST /api/popcasts/:id/export/audio
// Accepts the client's current view (ordered list of bubble segments) and
// concatenates the corresponding audio slices into a single WAV file.
app.post("/api/popcasts/:id/export/audio", async (c) => {
  const popcast = getPopcast(c.req.param("id"));
  if (!popcast) return c.json({ error: "popcast not found" }, 404);
  if (!popcast.audioUrl) return c.json({ error: "no audio file for this popcast" }, 404);

  const body = await c.req.json();
  const segments: { startMs: number; durationMs: number }[] = body.segments ?? [];
  if (!segments.length) return c.json({ error: "no segments provided" }, 400);

  const audioPath = path.join(UPLOADS_DIR, popcast.audioUrl);
  if (!fs.existsSync(audioPath)) {
    return c.json({ error: "audio file missing from storage" }, 404);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "popcaster-export-"));

  try {
    // Extract each slice as a WAV file
    const slicePaths: string[] = [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const slicePath = path.join(tmpDir, `slice_${i.toString().padStart(4, "0")}.wav`);
      const result = await runFfmpegSlice(audioPath, seg.startMs, seg.durationMs, slicePath);
      if (!result) {
        return c.json({ error: `failed to extract slice ${i}` }, 500);
      }
      slicePaths.push(slicePath);
    }

    // Concatenate all slices into one WAV
    const concatList = path.join(tmpDir, "concat.txt");
    const listContent = slicePaths.map((s) => `file '${s}'`).join("\n");
    fs.writeFileSync(concatList, listContent);

    const outputPath = path.join(tmpDir, "output.wav");
    const concatOk = await runFfmpegConcat(concatList, outputPath);
    if (!concatOk) {
      return c.json({ error: "failed to concatenate audio slices" }, 500);
    }

    const outputBuffer = fs.readFileSync(outputPath);
    const title = popcast.title.replace(/[^a-z0-9]/gi, "_").toLowerCase();
    return new Response(new Uint8Array(outputBuffer), {
      headers: {
        "Content-Type": "audio/wav",
        "Content-Disposition": `attachment; filename="${title}_export.wav"`,
      },
    });
  } finally {
    // Clean up temp directory
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function runFfmpegSlice(audioPath: string, startMs: number, durationMs: number, outPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", [
      "-y",
      "-ss", (startMs / 1000).toFixed(3),
      "-i", audioPath,
      "-t", (durationMs / 1000).toFixed(3),
      "-ar", "44100",
      "-ac", "2",
      "-f", "wav",
      outPath,
      "-loglevel", "error",
    ]);
    proc.on("close", (code) => resolve(code === 0));
  });
}

function runFfmpegConcat(concatList: string, outPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", [
      "-y",
      "-f", "concat",
      "-safe", "0",
      "-i", concatList,
      "-ar", "44100",
      "-ac", "2",
      "-f", "wav",
      outPath,
      "-loglevel", "error",
    ]);
    proc.on("close", (code) => resolve(code === 0));
  });
}

// GET /api/popcasts/:id/audio/slice?start=X&duration=Y
// Returns a WAV slice of the original audio for the given time range.
app.get("/api/popcasts/:id/audio/slice", async (c) => {
  const popcast = getPopcast(c.req.param("id"));
  if (!popcast) return c.json({ error: "popcast not found" }, 404);
  if (!popcast.audioUrl) return c.json({ error: "no audio file for this popcast" }, 404);

  const startMs = parseInt(c.req.query("start") ?? "0", 10);
  const durationMs = parseInt(c.req.query("duration") ?? "0", 10);
  if (durationMs <= 0) return c.json({ error: "duration must be positive" }, 400);

  const audioPath = path.join(UPLOADS_DIR, popcast.audioUrl);
  if (!fs.existsSync(audioPath)) {
    return c.json({ error: "audio file missing from storage" }, 404);
  }

  const startSec = startMs / 1000;
  const durationSec = durationMs / 1000;

  // Use ffmpeg to extract the slice as WAV
  const proc = spawn("ffmpeg", [
    "-y",
    "-ss", startSec.toFixed(3),
    "-i", audioPath,
    "-t", durationSec.toFixed(3),
    "-ar", "44100",
    "-ac", "2",
    "-f", "wav",
    "pipe:1",
    "-loglevel", "error",
  ]);

  const chunks: Buffer[] = [];
  let stderr = "";

  proc.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  proc.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });

  const result = await new Promise<{ ok: boolean; buffer?: Buffer; error?: string }>((resolve) => {
    proc.on("close", (code) => {
      if (code !== 0) {
        resolve({ ok: false, error: stderr || `ffmpeg exited with code ${code}` });
        return;
      }
      resolve({ ok: true, buffer: Buffer.concat(chunks) });
    });
  });

  if (!result.ok || !result.buffer) {
    console.error(`[Audio slice] ffmpeg failed: ${result.error}`);
    return c.json({ error: "failed to extract audio slice" }, 500);
  }

  return new Response(new Uint8Array(result.buffer), {
    headers: {
      "Content-Type": "audio/wav",
      "Content-Length": result.buffer.length.toString(),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
});

// ── Job processing (spawns Python transcribe.py) ───────────
const TRANSCRIBE_PY = process.env.POPCASTER_TRANSCRIBE ?? path.resolve(import.meta.dir, "../../transcribe/transcribe.py");

interface TranscriptionSettings {
  diarization?: string;
  topicCount?: string;
  skipSpeakers?: string[];
}

function processJob(jobId: string, settings?: TranscriptionSettings): void {
  const job = jobs.get(jobId);
  if (!job) return;

  job.status = "processing";
  updateJobStatus(jobId, "processing");
  console.log(`[Job ${jobId}] Starting transcription for ${job.filename}`);

  const args = [TRANSCRIBE_PY, job.filePath, "--title", job.title];

  // Add transcription settings as CLI args
  if (settings?.diarization) args.push("--diarization", settings.diarization);
  if (settings?.topicCount) args.push("--topic-count", settings.topicCount);
  if (settings?.skipSpeakers && settings.skipSpeakers.length > 0) {
    args.push("--skip-speakers", JSON.stringify(settings.skipSpeakers));
  }

  const proc = spawn("uv", ["run", ...args], {
    // import.meta.dir = services/api/src → three levels up is the repo root
    cwd: path.resolve(import.meta.dir, "../../.."),
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";

  proc.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString();
    console.log(`[Job ${jobId}]`, chunk.toString().trim());
  });

  proc.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
    console.error(`[Job ${jobId} error]`, chunk.toString().trim());
  });

  proc.on("close", (code) => {
    console.log(`[Job ${jobId}] code: ${code}`);
    if (code === 0 && stdout) {
      try {
        // Extract JSON from mixed stdout (progress messages + JSON)
        const jsonStart = stdout.indexOf("{");
        const jsonEnd = stdout.lastIndexOf("}");
        if (jsonStart === -1 || jsonEnd === -1) {
          throw new Error("no JSON object found in stdout");
        }
        const jsonStr = stdout.slice(jsonStart, jsonEnd + 1);
        const payload = JSON.parse(jsonStr) as CreatePopcastRequest;
        const popcast = insertPopcast({
          title: payload.title,
          description: payload.description,
          source: "converted" as const,
          schemaVersion: SCHEMA_VERSION,
          audioUrl: path.basename(job.filePath), // store filename for slice endpoint
          speakers: payload.speakers ?? [],
          bubbles: payload.bubbles,
          configs: payload.configs ?? [],
          defaultConfigId: payload.defaultConfigId,
        });
        job.popcastId = popcast.id;
        job.status = "done";
        updateJobStatus(jobId, "done", popcast.id);
        console.log(`[Job ${jobId}] Done — popcast ${popcast.id}`);
      } catch (err) {
        job.status = "error";
        job.error = "failed to parse transcription output";
        updateJobStatus(jobId, "error", null, job.error);
        console.error(`[Job ${jobId}] Parse error:`, err);
      }
    } else {
      job.status = "error";
      job.error = stderr || `process exited with code ${code}`;
      updateJobStatus(jobId, "error", null, job.error);
      console.error(`[Job ${jobId}] Failed:`, job.error);
    }
  });
}

const PORT = parseInt(process.env.PORT || "3000", 10);

const server = serve({ fetch: app.fetch, port: PORT });

console.log(`Popcaster API running on http://localhost:${PORT}`);

// Graceful shutdown — flush WAL checkpoint
function shutdown() {
  console.log("Shutting down API server...");
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

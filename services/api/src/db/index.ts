import { Database } from "bun:sqlite";
import { nanoid } from "nanoid";
import type { Popcast, Bubble, Speaker, Config } from "@popcaster/shared";
import path from "node:path";

// ── SQLite store (Bun built-in, zero external deps) ───────

const DB_PATH = path.resolve(process.env.POPCASTER_DB ?? "popcaster.db");
const db = new Database(DB_PATH, { create: true });

// WAL mode for better concurrent reads
db.exec("PRAGMA journal_mode=WAL");
db.exec("PRAGMA foreign_keys=ON");

// ── Schema ─────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS popcasts (
    id              TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    description     TEXT,
    source          TEXT NOT NULL,
    schema_version  TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    audio_url       TEXT,
    speakers        TEXT NOT NULL,   -- JSON
    bubbles         TEXT NOT NULL,   -- JSON
    configs         TEXT NOT NULL,   -- JSON
    default_config_id TEXT
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS jobs (
    id          TEXT PRIMARY KEY,
    filename    TEXT NOT NULL,
    file_path   TEXT NOT NULL,
    title       TEXT NOT NULL,
    status      TEXT NOT NULL,
    popcast_id  TEXT,
    error       TEXT,
    created_at  TEXT NOT NULL
  )
`);

// ── Prepared statements ────────────────────────────────────
const insertStmt = db.prepare(`
  INSERT INTO popcasts (id, title, description, source, schema_version, created_at,
                        audio_url, speakers, bubbles, configs, default_config_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const getByIdStmt = db.prepare("SELECT * FROM popcasts WHERE id = ?");
const listStmt = db.prepare(
  "SELECT * FROM popcasts ORDER BY created_at DESC LIMIT ? OFFSET ?"
);
const countStmt = db.prepare("SELECT COUNT(*) as total FROM popcasts");
const deleteStmt = db.prepare("DELETE FROM popcasts WHERE id = ?");
const updateConfigsStmt = db.prepare(
  "UPDATE popcasts SET configs = ?, default_config_id = ? WHERE id = ?"
);
const updateMetaStmt = db.prepare(
  "UPDATE popcasts SET title = ?, description = ?, speakers = ? WHERE id = ?"
);

// ── Helpers ────────────────────────────────────────────────
function toPopcast(r: Record<string, unknown>): Popcast {
  return {
    id: r.id as string,
    title: r.title as string,
    description: (r.description as string | null) ?? undefined,
    source: r.source as Popcast["source"],
    schemaVersion: r.schema_version as string,
    createdAt: r.created_at as string,
    audioUrl: (r.audio_url as string | null) ?? undefined,
    speakers: JSON.parse(r.speakers as string) as Speaker[],
    bubbles: JSON.parse(r.bubbles as string) as Bubble[],
    configs: JSON.parse(r.configs as string) as Config[],
    defaultConfigId: (r.default_config_id as string | null) ?? undefined,
  };
}

// ── Public API ─────────────────────────────────────────────

/** Insert a new popcast */
export function insertPopcast(popcast: Omit<Popcast, "id" | "createdAt">): Popcast {
  const id = nanoid();
  const now = new Date().toISOString();

  insertStmt.run(
    id,
    popcast.title,
    popcast.description ?? null,
    popcast.source,
    popcast.schemaVersion,
    now,
    popcast.audioUrl ?? null,
    JSON.stringify(popcast.speakers),
    JSON.stringify(popcast.bubbles),
    JSON.stringify(popcast.configs),
    popcast.defaultConfigId ?? null
  );

  return { ...popcast, id, createdAt: now };
}

/** Get a popcast by ID */
export function getPopcast(id: string): Popcast | undefined {
  const row = getByIdStmt.get(id) as Record<string, unknown> | undefined;
  if (!row) return undefined;
  return toPopcast(row);
}

/** List popcasts with optional filtering */
export function listPopcasts(options?: {
  source?: string;
  limit?: number;
  offset?: number;
}): Popcast[] {
  const limit = options?.limit ?? 50;
  const offset = options?.offset ?? 0;

  let rows: Record<string, unknown>[];

  if (options?.source) {
    const stmt = db.prepare(
      "SELECT * FROM popcasts WHERE source = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
    );
    rows = stmt.all(options.source, limit, offset) as Record<string, unknown>[];
  } else {
    rows = listStmt.all(limit, offset) as Record<string, unknown>[];
  }

  return rows.map(toPopcast);
}

/** Delete a popcast */
export function deletePopcast(id: string): boolean {
  const result = deleteStmt.run(id);
  return result.changes > 0;
}

const audioRefStmt = db.prepare("SELECT 1 FROM popcasts WHERE audio_url = ? LIMIT 1");
const deleteJobsStmt = db.prepare("DELETE FROM jobs WHERE popcast_id = ?");

/** True if any popcast still references this audio file */
export function isAudioReferenced(audioUrl: string): boolean {
  return audioRefStmt.get(audioUrl) !== null;
}

/** Remove job records belonging to a deleted popcast */
export function deleteJobsForPopcast(popcastId: string): void {
  deleteJobsStmt.run(popcastId);
}

/** Update configs for a popcast */
export function updatePopcastConfigs(
  id: string,
  configs: Config[],
  defaultConfigId?: string
): Popcast | undefined {
  const result = updateConfigsStmt.run(
    JSON.stringify(configs),
    defaultConfigId ?? null,
    id
  );
  if (result.changes === 0) return undefined;
  return getPopcast(id);
}

/**
 * Update the human-editable metadata (title, description, speaker names/colors).
 * Omitted fields keep their current value; `description: null` clears it.
 * Speaker ids are never changed here — bubbles reference them.
 */
export function updatePopcastMeta(
  id: string,
  patch: { title?: string; description?: string | null; speakers?: Speaker[] }
): Popcast | undefined {
  const existing = getPopcast(id);
  if (!existing) return undefined;

  const description =
    patch.description === undefined ? (existing.description ?? null) : patch.description;

  updateMetaStmt.run(
    patch.title ?? existing.title,
    description,
    JSON.stringify(patch.speakers ?? existing.speakers),
    id
  );
  return getPopcast(id);
}

/** Close the database (call on shutdown) */
export function closeDb(): void {
  db.close();
}

// ── Job persistence ────────────────────────────────────────

export interface JobRow {
  id: string;
  filename: string;
  file_path: string;
  title: string;
  status: string;
  popcast_id: string | null;
  error: string | null;
  created_at: string;
}

const insertJobStmt = db.prepare(
  "INSERT INTO jobs (id, filename, file_path, title, status, popcast_id, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
);
const updateJobStatusStmt = db.prepare(
  "UPDATE jobs SET status = ?, popcast_id = ?, error = ? WHERE id = ?"
);
const getJobStmt = db.prepare("SELECT * FROM jobs WHERE id = ?");
const getStaleJobsStmt = db.prepare(
  "SELECT * FROM jobs WHERE status IN ('pending', 'processing')"
);

/** Insert a new job record */
export function insertJob(id: string, filename: string, filePath: string, title: string): void {
  insertJobStmt.run(id, filename, filePath, title, "pending", null, null, new Date().toISOString());
}

/** Update a job's status (and optionally popcast_id / error) */
export function updateJobStatus(id: string, status: string, popcastId?: string | null, error?: string | null): void {
  updateJobStatusStmt.run(status, popcastId ?? null, error ?? null, id);
}

/** Get a job by ID */
export function getJob(id: string): JobRow | undefined {
  return getJobStmt.get(id) as JobRow | undefined;
}

/** Get all jobs that were in-flight when the server last shut down */
export function getStaleJobs(): JobRow[] {
  return getStaleJobsStmt.all() as JobRow[];
}

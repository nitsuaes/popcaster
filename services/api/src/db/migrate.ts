/**
 * Run with: bun run db:migrate
 * Creates/updates the SQLite schema. Safe to run multiple times.
 */
import { Database } from "bun:sqlite";
import path from "node:path";

const DB_PATH = path.resolve(process.env.POPCASTER_DB ?? "popcaster.db");
const db = new Database(DB_PATH, { create: true });

console.log(`Migrating ${DB_PATH}...`);

db.exec("PRAGMA journal_mode=WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS popcasts (
    id              TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    description     TEXT,
    source          TEXT NOT NULL,
    schema_version  TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    audio_url       TEXT,
    speakers        TEXT NOT NULL,
    bubbles         TEXT NOT NULL,
    configs         TEXT NOT NULL,
    default_config_id TEXT
  )
`);

// Verify
const tables = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='popcasts'"
).all();

if (tables.length > 0) {
  console.log("✓ popcasts table ready");
} else {
  console.error("✗ migration failed");
  process.exit(1);
}

db.close();
console.log("Done.");

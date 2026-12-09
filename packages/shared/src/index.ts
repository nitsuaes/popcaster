/** Shared types and utilities for Popcaster */

// Types (type-only re-exports)
export type { Bubble } from "./types/bubble.js";
export type { Keyword } from "./types/bubble.js";
export type { Speaker } from "./types/speaker.js";
export type { SortBy, Config, SpeakerFilter, TopicFilter } from "./types/config.js";
export type { Popcast, CreatePopcastRequest, CreatePopcastResponse } from "./types/popcast.js";

// Values (regular re-exports — needed so SCHEMA_VERSION isn't treated as type-only)
export { SCHEMA_VERSION } from "./types/config.js";

// Validation helpers
export { validatePopcast, validateBubble } from "./validators.js";

// Utility: generate a stable color for a speaker by name
export function speakerColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % 10;
  return ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#3b82f6", "#ef4444", "#8b5cf6", "#14b8a6", "#f97316", "#84cc16"][idx];
}

/** A complete popcast document */
import type { Bubble } from "./bubble.js";
import type { Speaker } from "./speaker.js";
import type { Config } from "./config.js";

export interface Popcast {
  /** Unique identifier */
  id: string;

  /** Display title */
  title: string;

  /** Optional subtitle/description */
  description?: string;

  /** Where this popcast came from */
  source: "recorded" | "converted" | "imported";

  /** Schema version for compatibility checks */
  schemaVersion: string;

  /** When created */
  createdAt: string; // ISO 8601

  /** Optional audio file reference (local path or URL) */
  audioUrl?: string;

  /** Speakers in this popcast */
  speakers: Speaker[];

  /** All utterance bubbles, default-ordered by timestamp */
  bubbles: Bubble[];

  /** Named configurations (filters, sorts, blocklists) */
  configs: Config[];

  /** Default config ID to use when opening */
  defaultConfigId?: string;
}

/** Request body for creating a new popcast */
export interface CreatePopcastRequest {
  title: string;
  description?: string;
  source: Popcast["source"];
  audioUrl?: string;
  speakers: Speaker[];
  bubbles: Bubble[];
  configs?: Config[];
  defaultConfigId?: string;
}

/** Response after successful creation */
export interface CreatePopcastResponse {
  id: string;
  title: string;
  bubbleCount: number;
  speakerCount: number;
  createdAt: string;
}

/**
 * A single utterance bubble — the fundamental unit of a popcast.
 */
export interface Bubble {
  /** Unique identifier (nanoid or similar) */
  id: string;

  /** Speaker who said this utterance */
  speakerId: string;

  /** Full text of the utterance */
  text: string;

  /** Position in the original audio (milliseconds from start) */
  startOffsetMs: number;

  /** Duration of this utterance segment (milliseconds) */
  durationMs: number;

  /** Auto-extracted and manually-added keywords */
  keywords: Keyword[];

  /** User-assigned topic categories */
  topics: string[];

  /** Per-user state: pinned bubbles stay visible when played */
  pinned?: boolean;

  /** Per-user state: whether this bubble has been played */
  played?: boolean;
}

/** A keyword attached to a bubble, with source metadata */
export interface Keyword {
  /** The keyword/phrase itself */
  value: string;

  /** How this keyword was generated */
  source: "auto" | "manual";

  /** Relevance score (0-1), only meaningful for auto-generated */
  score?: number;

  /** Method used for auto-extraction */
  method?: "tfidf" | "keybert" | "lsi";
}

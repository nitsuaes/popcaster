/** How bubbles are ordered in the UI */
export type SortBy = "timestamp" | "speaker" | "topic" | "keyword" | "custom";

/** A saved configuration: filter + sort + blocklist set */
export interface Config {
  /** Unique identifier */
  id: string;

  /** Human-readable name (e.g., "Study Mode", "Skip Politics") */
  name: string;

  /** Bubble ordering */
  sortBy: SortBy;

  /** Speaker inclusion/exclusion rules */
  speakerFilters: SpeakerFilter[];

  /** Topic whitelist/blacklist */
  topicFilters: TopicFilter[];

  /** Keywords to hide bubbles containing these terms */
  blocklist: string[];

  /** Explicit bubble order (only used when sortBy === "custom") */
  customOrder?: string[];

  /** Whether this config is a preset or user-created */
  isPreset?: boolean;
}

/** Filter rule for speakers */
export interface SpeakerFilter {
  speakerId: string;
  mode: "include" | "exclude";
}

/** Filter rule for topics */
export interface TopicFilter {
  topic: string;
  mode: "include" | "exclude";
}

/** Schema version — increment when breaking changes are made */
export const SCHEMA_VERSION = "1.0.0";

/** A speaker in a popcast — identified by voice characteristics or manual entry */
export interface Speaker {
  /** Unique identifier */
  id: string;

  /** Display name (can be "Unknown Speaker 1" until disambiguated) */
  name: string;

  /** Optional avatar URL */
  avatarUrl?: string;

  /** Voice print hash for diarization matching */
  voicePrintHash?: string;

  /** Color assigned for UI differentiation */
  color?: string;
}

/** Default color palette for speakers when auto-assigned */
export const SPEAKER_COLORS = [
  "#6366f1", // indigo
  "#ec4899", // pink
  "#10b981", // emerald
  "#f59e0b", // amber
  "#3b82f6", // blue
  "#ef4444", // red
  "#8b5cf6", // violet
  "#14b8a6", // teal
  "#f97316", // orange
  "#84cc16", // lime
] as const;

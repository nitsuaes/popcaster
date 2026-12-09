/** Per-user bubble state — this is client-side only, never part of the shared schema. */
export interface BubbleState {
  /** The bubble has been played and is "popped" unless pinned. */
  played: boolean;
  /** Pinned bubbles stay visible after playing. */
  pinned: boolean;
}

export type BubbleStates = Record<string, BubbleState>;

export const DEFAULT_BUBBLE_STATE: BubbleState = {
  played: false,
  pinned: false,
};

import type { Bubble as BubbleType, Speaker } from "@popcaster/shared";
import { Bubble } from "./Bubble";
import type { BubbleStates } from "../state/viewer";
import { DEFAULT_BUBBLE_STATE } from "../state/viewer";

interface Props {
  bubbles: BubbleType[];
  speakers: Speaker[];
  states: BubbleStates;
  playingId: string | null;
  onPlay: (bubble: BubbleType) => void;
  onTogglePin: (bubble: BubbleType) => void;
  emptyMessage?: string;
}

export function BubbleList({
  bubbles,
  speakers,
  states,
  playingId,
  onPlay,
  onTogglePin,
  emptyMessage = "No bubbles match the current filters.",
}: Props) {
  const speakerMap = new Map(speakers.map((s) => [s.id, s]));

  return (
    <div className="bubble-list">
      <div className="bubble-stream">
        {bubbles.length === 0 ? (
          <p className="empty-state">{emptyMessage}</p>
        ) : (
          bubbles.map((bubble) => {
            const state = states[bubble.id] ?? DEFAULT_BUBBLE_STATE;
            return (
              <Bubble
                key={bubble.id}
                bubble={bubble}
                speaker={speakerMap.get(bubble.speakerId)}
                isPlaying={playingId === bubble.id}
                pinned={state.pinned}
                played={state.played}
                onPlay={onPlay}
                onTogglePin={onTogglePin}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

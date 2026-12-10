import type { Bubble as BubbleType, Speaker } from "@popcaster/shared";
import { useEffect, useRef } from "react";
import { useT } from "../i18n";
import type { BubbleStates } from "../state/viewer";
import { DEFAULT_BUBBLE_STATE } from "../state/viewer";
import { Bubble } from "./Bubble";

interface Props {
  bubbles: BubbleType[];
  speakers: Speaker[];
  states: BubbleStates;
  playingId: string | null;
  onPlay: (bubble: BubbleType) => void;
  onTogglePin: (bubble: BubbleType) => void;
  emptyMessage?: string;
  /** Bubble the keyboard is pointing at (see the shortcut list, `?`). */
  focusedId?: string | null;
}

export function BubbleList({
  bubbles,
  speakers,
  states,
  playingId,
  onPlay,
  onTogglePin,
  emptyMessage,
  focusedId,
}: Props) {
  const t = useT();
  const resolvedEmpty = emptyMessage ?? t("viewer.emptyFilters");
  const speakerMap = new Map(speakers.map((s) => [s.id, s]));
  const streamRef = useRef<HTMLDivElement>(null);

  // Keep the keyboard-focused bubble on screen.
  useEffect(() => {
    if (!focusedId || !streamRef.current) return;
    const el = streamRef.current.querySelector<HTMLElement>(`[data-bubble-id="${focusedId}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [focusedId]);

  return (
    <div className="bubble-list">
      <div className="bubble-stream" ref={streamRef}>
        {bubbles.length === 0 ? (
          <p className="empty-state">{resolvedEmpty}</p>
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
                focused={bubble.id === focusedId}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

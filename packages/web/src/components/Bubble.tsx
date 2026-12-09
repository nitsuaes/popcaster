import type { Bubble as BubbleType, Speaker } from "@popcaster/shared";
import { speakerColor } from "@popcaster/shared";

interface Props {
  bubble: BubbleType;
  speaker?: Speaker;
  isPlaying: boolean;
  pinned: boolean;
  played: boolean;
  onPlay: (bubble: BubbleType) => void;
  onTogglePin: (bubble: BubbleType) => void;
  focused?: boolean;
}

export function Bubble({ bubble, speaker, isPlaying, pinned, played, onPlay, onTogglePin, focused = false }: Props) {
  const color = speaker?.color ?? speakerColor(speaker?.name ?? bubble.speakerId);
  const speakerName = speaker?.name ?? `Speaker ${bubble.speakerId}`;

  return (
    <article
      className={`bubble${pinned ? " pinned" : ""}${isPlaying ? " playing" : ""}${focused ? " focused" : ""}`}
      data-bubble-id={bubble.id}
      style={{ borderLeftColor: color }}
      aria-label={`${speakerName} at ${formatTime(bubble.startOffsetMs)}`}
      aria-current={focused ? "true" : undefined}
    >
      <header className="bubble-header">
        <span className="bubble-speaker" style={{ color }}>
          {speakerName}
        </span>
        <span className="bubble-time">
          {isPlaying
            ? "speaking…"
            : played
              ? `${formatTime(bubble.startOffsetMs)} · played`
              : formatTime(bubble.startOffsetMs)}
        </span>
      </header>

      <button
        type="button"
        className="bubble-body"
        onClick={() => onPlay(bubble)}
        aria-label={`Play bubble: ${bubble.text}`}
      >
        {bubble.text}
      </button>

      <footer className="bubble-footer">
        <div className="bubble-keywords">
          {bubble.keywords.map((kw) => (
            <span key={kw.value} className="keyword-tag">
              {kw.value}
            </span>
          ))}
        </div>
        <button
          type="button"
          className={`btn-icon pin-btn${pinned ? " is-pinned" : ""}`}
          onClick={() => onTogglePin(bubble)}
          aria-pressed={pinned}
          aria-label={pinned ? "Unpin bubble" : "Pin bubble so it stays visible after playing"}
          title={pinned ? "Unpin" : "Pin"}
        >
          {pinned ? "📌" : "📍"}
        </button>
      </footer>
    </article>
  );
}

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

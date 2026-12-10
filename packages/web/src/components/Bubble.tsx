import type { Bubble as BubbleType, Speaker } from "@popcaster/shared";
import { speakerColor } from "@popcaster/shared";
import { useT } from "../i18n";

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
  const t = useT();
  const color = speaker?.color ?? speakerColor(speaker?.name ?? bubble.speakerId);
  const speakerName = speaker?.name ?? t("bubble.speakerFallback", { id: bubble.speakerId });
  const time = formatTime(bubble.startOffsetMs);

  return (
    <article
      className={`bubble${pinned ? " pinned" : ""}${isPlaying ? " playing" : ""}${focused ? " focused" : ""}`}
      data-bubble-id={bubble.id}
      style={{ borderLeftColor: color }}
      aria-label={t("bubble.ariaLabel", { speaker: speakerName, time })}
      aria-current={focused ? "true" : undefined}
    >
      <header className="bubble-header">
        <span className="bubble-speaker" style={{ color }}>
          {speakerName}
        </span>
        <span className="bubble-time">
          {isPlaying ? t("bubble.speaking") : played ? t("bubble.played", { time }) : time}
        </span>
      </header>

      <button
        type="button"
        className="bubble-body"
        onClick={() => onPlay(bubble)}
        aria-label={t("bubble.playAria", { text: bubble.text })}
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
          aria-label={pinned ? t("bubble.unpinAria") : t("bubble.pinAria")}
          title={pinned ? t("bubble.unpinTitle") : t("bubble.pinTitle")}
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

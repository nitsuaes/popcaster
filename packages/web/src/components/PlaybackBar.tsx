import { useT } from "../i18n";

interface Props {
  supported: boolean;
  isAutoPlaying: boolean;
  progress: { done: number; total: number };
  nowPlayingText: string | null;
  canPlayAll: boolean;
  activeSource: "original" | "tts" | null;
  hasOriginalAudio: boolean;
  onPlayAll: () => void;
  onStop: () => void;
  onShowShortcuts: () => void;
}

export function PlaybackBar({
  supported,
  isAutoPlaying,
  progress,
  nowPlayingText,
  canPlayAll,
  activeSource,
  hasOriginalAudio,
  onPlayAll,
  onStop,
  onShowShortcuts,
}: Props) {
  const t = useT();
  const shortcutsBtn = (
    <button
      type="button"
      className="btn btn-small shortcuts-btn"
      onClick={onShowShortcuts}
      aria-label={t("playback.shortcutsAria")}
      title={t("playback.shortcutsTitle")}
    >
      ⌨️
    </button>
  );

  if (!supported) {
    return (
      <footer className="playback-bar" role="region" aria-label={t("playback.regionAria")}>
        <p className="playback-note">{t("playback.unsupported")}</p>
        {shortcutsBtn}
      </footer>
    );
  }

  return (
    <footer className="playback-bar" role="region" aria-label={t("playback.regionAria")}>
      <button
        type="button"
        className="btn btn-primary play-all-btn"
        onClick={isAutoPlaying ? onStop : onPlayAll}
        disabled={!isAutoPlaying && !canPlayAll}
      >
        {isAutoPlaying ? t("playback.stop") : t("playback.playAll")}
      </button>

      {isAutoPlaying && (
        <span className="progress-info">
          {progress.done} / {progress.total}
        </span>
      )}

      <span className="now-playing" aria-live="polite">
        {nowPlayingText
          ? `${activeSource === "original" ? "🔊" : "🗣️"} ${truncate(nowPlayingText, 90)}`
          : isAutoPlaying
            ? t("playback.starting")
            : t("playback.tapBubble")}
      </span>

      {hasOriginalAudio && !nowPlayingText && (
        <span className="audio-badge" title={t("playback.originalTitle")}>
          {t("playback.originalBadge")}
        </span>
      )}

      {shortcutsBtn}
    </footer>
  );
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

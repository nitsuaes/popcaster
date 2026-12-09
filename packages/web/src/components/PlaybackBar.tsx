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
  const shortcutsBtn = (
    <button
      type="button"
      className="btn btn-small shortcuts-btn"
      onClick={onShowShortcuts}
      aria-label="Keyboard shortcuts"
      title="Keyboard shortcuts (?)"
    >
      ⌨️
    </button>
  );

  if (!supported) {
    return (
      <footer className="playback-bar" role="region" aria-label="Playback">
        <p className="playback-note">
          Speech playback isn’t available in this browser. Chrome, Edge, and Safari support it.
        </p>
        {shortcutsBtn}
      </footer>
    );
  }

  return (
    <footer className="playback-bar" role="region" aria-label="Playback">
      <button
        type="button"
        className="btn btn-primary play-all-btn"
        onClick={isAutoPlaying ? onStop : onPlayAll}
        disabled={!isAutoPlaying && !canPlayAll}
      >
        {isAutoPlaying ? "⏹ Stop" : "▶ Play all"}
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
            ? "Starting…"
            : "Tap a bubble to hear it."}
      </span>

      {hasOriginalAudio && !nowPlayingText && (
        <span className="audio-badge" title="Original audio available">
          🔊 Original
        </span>
      )}

      {shortcutsBtn}
    </footer>
  );
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

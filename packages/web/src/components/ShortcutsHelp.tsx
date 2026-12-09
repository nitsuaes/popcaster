interface Props {
  onClose: () => void;
}

const SHORTCUTS: [string, string][] = [
  ["J / ↓", "Next bubble"],
  ["K / ↑", "Previous bubble"],
  ["Space", "Play the focused bubble — or play all if none is focused"],
  ["Enter", "Play the focused bubble"],
  ["P", "Pin or unpin the focused bubble"],
  ["X", "Pop the focused bubble (mark it played)"],
  ["A", "Play all / stop"],
  ["R", "Restore popped bubbles"],
  ["S", "Save the current view as a config"],
  ["?", "Show or hide this list"],
  ["Esc", "Close this list / clear focus"],
];

export function ShortcutsHelp({ onClose }: Props) {
  return (
    <div className="modal-backdrop" onClick={onClose} onKeyUp={(e) => e.key === "Escape" && onClose()}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="shortcuts-heading" className="modal-title">
          Keyboard shortcuts
        </h2>
        <dl className="shortcuts-list">
          {SHORTCUTS.map(([key, label]) => (
            <div key={key} className="shortcut-row">
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
        <p className="field-hint">Shortcuts pause while you're typing in a field.</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

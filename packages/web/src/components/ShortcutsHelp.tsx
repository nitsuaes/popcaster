import { useT, type MessageKey } from "../i18n";

interface Props {
  onClose: () => void;
}

// Key combos are universal; labels are resolved through the catalog.
const SHORTCUTS: [string, MessageKey][] = [
  ["J / ↓", "shortcuts.nextBubble"],
  ["K / ↑", "shortcuts.prevBubble"],
  ["Space", "shortcuts.space"],
  ["Enter", "shortcuts.enter"],
  ["P", "shortcuts.pin"],
  ["X", "shortcuts.pop"],
  ["A", "shortcuts.playAll"],
  ["R", "shortcuts.restore"],
  ["S", "shortcuts.saveConfig"],
  ["?", "shortcuts.toggleHelp"],
  ["Esc", "shortcuts.close"],
];

export function ShortcutsHelp({ onClose }: Props) {
  const t = useT();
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
          {t("shortcuts.heading")}
        </h2>
        <dl className="shortcuts-list">
          {SHORTCUTS.map(([key, labelKey]) => (
            <div key={key} className="shortcut-row">
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{t(labelKey)}</dd>
            </div>
          ))}
        </dl>
        <p className="field-hint">{t("shortcuts.typingHint")}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>
            {t("shortcuts.gotIt")}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";

interface Props {
  blocklist: string[];
  onBlocklistChange: (next: string[]) => void;
}

/**
 * Blocklist editor. Changes apply immediately — there's no save step,
 * because the blocklist is just a filter over the visible stream.
 */
export function ConfigPanel({ blocklist, onBlocklistChange }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");

  function addKeyword() {
    const kw = draft.trim().toLowerCase();
    setDraft("");
    if (!kw || blocklist.includes(kw)) return;
    onBlocklistChange([...blocklist, kw]);
  }

  function removeKeyword(kw: string) {
    onBlocklistChange(blocklist.filter((x) => x !== kw));
  }

  return (
    <div className="config-panel">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        ⚙️ Filters{blocklist.length > 0 ? ` (${blocklist.length})` : ""}
      </button>

      {open && (
        <div className="config-drawer" role="dialog" aria-label="Bubble filters">
          <h3>Blocked keywords</h3>
          <p className="config-hint">
            Bubbles containing any of these words are hidden from the stream.
          </p>

          <div className="blocklist-input">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addKeyword()}
              placeholder="Add keyword…"
              aria-label="Add blocked keyword"
            />
            <button type="button" onClick={addKeyword} aria-label="Add blocked keyword">
              +
            </button>
          </div>

          <div className="blocklist-tags">
            {blocklist.length === 0 ? (
              <span className="config-empty">No blocked keywords yet.</span>
            ) : (
              blocklist.map((kw) => (
                <span key={kw} className="blocklist-tag">
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeKeyword(kw)}
                    aria-label={`Remove ${kw} from blocklist`}
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="config-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

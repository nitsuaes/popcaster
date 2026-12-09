import { useState } from "react";
import type { Config, SortBy } from "@popcaster/shared";

interface Props {
  blocklist: string[];
  onBlocklistChange: (next: string[]) => void;
  sortBy: SortBy;
  activeSpeakerIds: Set<string>;
  activeTopicCount: number;
  configs: Config[];
  onLoadConfig: (config: Config) => void;
  onSaveConfig: (name: string) => void;
}

/**
 * Config panel: blocklist editor + saved config management.
 * Changes apply immediately — there's no save step for the blocklist,
 * but you can save the current state as a named config for later.
 */
export function ConfigPanel({
  blocklist,
  onBlocklistChange,
  sortBy,
  activeSpeakerIds,
  activeTopicCount,
  configs,
  onLoadConfig,
  onSaveConfig,
}: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saveName, setSaveName] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);

  function addKeyword() {
    const kw = draft.trim().toLowerCase();
    setDraft("");
    if (!kw || blocklist.includes(kw)) return;
    onBlocklistChange([...blocklist, kw]);
  }

  function removeKeyword(kw: string) {
    onBlocklistChange(blocklist.filter((x) => x !== kw));
  }

  function handleSave() {
    const name = saveName.trim();
    if (!name) return;
    onSaveConfig(name);
    setSaveName("");
    setShowSaveDialog(false);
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
          {/* Saved configs section */}
          {configs.length > 0 && (
            <>
              <h3>Saved configs</h3>
              <div className="config-list">
                {configs.map((cfg) => (
                  <div key={cfg.id} className="config-item">
                    <span className="config-name">{cfg.name}</span>
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => onLoadConfig(cfg)}
                      aria-label={`Load config: ${cfg.name}`}
                    >
                      Load
                    </button>
                  </div>
                ))}
              </div>
              <hr className="config-divider" />
            </>
          )}

          {/* Current state summary */}
          <h3>Current view</h3>
          <p className="config-hint">
            Sort: <strong>{sortBy}</strong> · Speakers: <strong>{activeSpeakerIds.size}</strong> active
            {activeTopicCount > 0 && <> · Topics: <strong>{activeTopicCount}</strong></>}
            {blocklist.length > 0 && <> · Blocked: <strong>{blocklist.length}</strong></>}
          </p>

          {!showSaveDialog ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowSaveDialog(true)}
            >
              💾 Save current view as config…
            </button>
          ) : (
            <div className="save-config-dialog">
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
                placeholder="Config name (e.g., 'Study Mode')"
                aria-label="Config name"
                autoFocus
              />
              <div className="save-config-actions">
                <button type="button" className="btn btn-primary" onClick={handleSave} disabled={!saveName.trim()}>
                  Save
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowSaveDialog(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          <hr className="config-divider" />

          {/* Blocklist editor */}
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

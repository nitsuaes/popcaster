import type { Config, SortBy } from "@popcaster/shared";
import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

interface Props {
  blocklist: string[];
  onBlocklistChange: (next: string[]) => void;
  sortBy: SortBy;
  activeSpeakerIds: Set<string>;
  activeTopicCount: number;
  configs: Config[];
  onLoadConfig: (config: Config) => void;
  onSaveConfig: (name: string) => void;
  onExportConfigs: () => void;
  onImportConfigs: (text: string) => Promise<string>;
  /** Bumped by a keyboard shortcut to open the save dialog. */
  saveRequest?: number;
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
  onExportConfigs,
  onImportConfigs,
  saveRequest = 0,
}: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saveName, setSaveName] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [ioMsg, setIoMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Let `s` (save config) reach the dialog without threading a ref through the tree.
  useEffect(() => {
    if (saveRequest > 0) {
      setOpen(true);
      setShowSaveDialog(true);
    }
  }, [saveRequest]);

  async function handleImport(file: File) {
    setIoMsg(t("config.importing"));
    try {
      const msg = await onImportConfigs(await file.text());
      setIoMsg(msg);
    } catch (err) {
      setIoMsg(err instanceof Error ? err.message : t("config.importFailed"));
    }
  }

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

  const currentView = [
    t("config.currentSort", { sort: sortBy }),
    t("config.currentSpeakers", { count: activeSpeakerIds.size }),
    activeTopicCount > 0 ? t("config.currentTopics", { count: activeTopicCount }) : null,
    blocklist.length > 0 ? t("config.currentBlocked", { count: blocklist.length }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="config-panel">
      <button type="button" className="btn btn-secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {t("config.filtersButton")}
        {blocklist.length > 0 ? ` (${blocklist.length})` : ""}
      </button>

      {open && (
        <div className="config-drawer" role="dialog" aria-label={t("config.drawerAria")}>
          {/* Saved configs section */}
          {configs.length > 0 && (
            <>
              <h3>{t("config.savedConfigs")}</h3>
              <div className="config-list">
                {configs.map((cfg) => (
                  <div key={cfg.id} className="config-item">
                    <span className="config-name">{cfg.name}</span>
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => onLoadConfig(cfg)}
                      aria-label={t("config.loadAria", { name: cfg.name })}
                    >
                      {t("config.load")}
                    </button>
                  </div>
                ))}
              </div>
              <hr className="config-divider" />
            </>
          )}

          {/* Share configs section */}
          <h3>{t("config.shareConfigs")}</h3>
          <p className="config-hint">{t("config.shareHint")}</p>
          <div className="config-io">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setIoMsg("");
                onExportConfigs();
              }}
              disabled={configs.length === 0}
              title={configs.length === 0 ? t("config.exportDisabledTitle") : undefined}
            >
              {t("config.export")}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
              {t("config.import")}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImport(file);
                e.target.value = "";
              }}
              aria-label={t("config.importAria")}
            />
          </div>
          {ioMsg && <p className="config-io-msg">{ioMsg}</p>}

          {configs.length > 0 && <hr className="config-divider" />}

          {/* Current state summary */}
          <h3>{t("config.currentView")}</h3>
          <p className="config-hint">{currentView}</p>

          {!showSaveDialog ? (
            <button type="button" className="btn btn-secondary" onClick={() => setShowSaveDialog(true)}>
              {t("config.saveCurrentView")}
            </button>
          ) : (
            <div className="save-config-dialog">
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
                placeholder={t("config.namePlaceholder")}
                aria-label={t("config.nameAria")}
                autoFocus
              />
              <div className="save-config-actions">
                <button type="button" className="btn btn-primary" onClick={handleSave} disabled={!saveName.trim()}>
                  {t("common.save")}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowSaveDialog(false)}>
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          )}

          <hr className="config-divider" />

          {/* Blocklist editor */}
          <h3>{t("config.blockedKeywords")}</h3>
          <p className="config-hint">{t("config.blockedHint")}</p>

          <div className="blocklist-input">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addKeyword()}
              placeholder={t("config.addKeywordPlaceholder")}
              aria-label={t("config.addKeywordAria")}
            />
            <button type="button" onClick={addKeyword} aria-label={t("config.addKeywordAria")}>
              +
            </button>
          </div>

          <div className="blocklist-tags">
            {blocklist.length === 0 ? (
              <span className="config-empty">{t("config.noBlocked")}</span>
            ) : (
              blocklist.map((kw) => (
                <span key={kw} className="blocklist-tag">
                  {kw}
                  <button type="button" onClick={() => removeKeyword(kw)} aria-label={t("config.removeKeywordAria", { kw })}>
                    ×
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="config-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
              {t("common.done")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

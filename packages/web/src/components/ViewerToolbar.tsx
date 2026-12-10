import type { Config, SortBy, Speaker } from "@popcaster/shared";
import { useT } from "../i18n";
import { ConfigPanel } from "./ConfigPanel";

interface Props {
  sortBy: SortBy;
  onSortChange: (sort: SortBy) => void;
  speakers: Speaker[];
  activeSpeakerIds: Set<string>;
  onToggleSpeaker: (id: string) => void;
  allTopics: string[];
  activeTopics: Set<string>;
  onToggleTopic: (topic: string) => void;
  blocklist: string[];
  onBlocklistChange: (next: string[]) => void;
  poppedCount: number;
  onRestorePopped: () => void;
  onExportText: () => void;
  onExportAudio?: () => void;
  hasOriginalAudio?: boolean;
  configs: Config[];
  onLoadConfig: (config: Config) => void;
  onSaveConfig: (name: string) => void;
  onExportConfigs: () => void;
  onImportConfigs: (text: string) => Promise<string>;
  saveRequest?: number;
  savedPosition?: { bubbleId: string; timeMs: number } | null;
  onResume?: () => void;
  onDismissSavedPosition?: () => void;
}

export function ViewerToolbar({
  sortBy,
  onSortChange,
  speakers,
  activeSpeakerIds,
  onToggleSpeaker,
  allTopics,
  activeTopics,
  onToggleTopic,
  blocklist,
  onBlocklistChange,
  poppedCount,
  onRestorePopped,
  onExportText,
  onExportAudio,
  hasOriginalAudio,
  configs,
  onLoadConfig,
  onSaveConfig,
  onExportConfigs,
  onImportConfigs,
  saveRequest,
  savedPosition,
  onResume,
  onDismissSavedPosition,
}: Props) {
  const t = useT();
  return (
    <div className="bubble-toolbar">
      {savedPosition && onResume && (
        <div className="resume-banner">
          <span>{t("toolbar.resumePrompt")}</span>
          <button type="button" className="btn btn-small" onClick={onResume}>
            {t("toolbar.resume")}
          </button>
          <button
            type="button"
            className="btn btn-small"
            onClick={onDismissSavedPosition}
            aria-label={t("toolbar.dismissResume")}
          >
            ✗
          </button>
        </div>
      )}
      <label className="sort-select">
        {t("toolbar.sortLabel")}
        <select value={sortBy} onChange={(e) => onSortChange(e.target.value as SortBy)} aria-label={t("toolbar.sortAria")}>
          <option value="timestamp">{t("toolbar.sortTimestamp")}</option>
          <option value="speaker">{t("toolbar.sortSpeaker")}</option>
          <option value="topic">{t("toolbar.sortTopic")}</option>
          <option value="keyword">{t("toolbar.sortKeyword")}</option>
        </select>
      </label>

      <div className="speaker-toggles" role="group" aria-label={t("toolbar.speakerFilters")}>
        {speakers.map((s) => {
          const active = activeSpeakerIds.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              className={`speaker-toggle ${active ? "active" : "muted"}`}
              style={{ borderColor: s.color }}
              aria-pressed={active}
              onClick={() => onToggleSpeaker(s.id)}
            >
              {s.name}
            </button>
          );
        })}
      </div>

      {allTopics.length > 0 && (
        <div className="topic-toggles" role="group" aria-label={t("toolbar.topicFilters")}>
          {allTopics.map((topic) => {
            const active = activeTopics.has(topic);
            return (
              <button
                key={topic}
                type="button"
                className={`topic-toggle ${active ? "active" : "muted"}`}
                aria-pressed={active}
                onClick={() => onToggleTopic(topic)}
                title={topic}
              >
                {topic}
              </button>
            );
          })}
        </div>
      )}

      <div className="toolbar-spacer" />

      {poppedCount > 0 && (
        <button type="button" className="btn btn-secondary restore-btn" onClick={onRestorePopped}>
          {t("toolbar.restorePopped", { count: poppedCount })}
        </button>
      )}
      <button type="button" className="btn btn-secondary" onClick={onExportText} aria-label={t("toolbar.exportTextAria")}>
        {t("toolbar.exportText")}
      </button>
      {hasOriginalAudio && onExportAudio && (
        <button type="button" className="btn btn-secondary" onClick={onExportAudio} aria-label={t("toolbar.exportAudioAria")}>
          {t("toolbar.exportAudio")}
        </button>
      )}
      <ConfigPanel
        blocklist={blocklist}
        onBlocklistChange={onBlocklistChange}
        sortBy={sortBy}
        activeSpeakerIds={activeSpeakerIds}
        activeTopicCount={activeTopics.size}
        configs={configs}
        onLoadConfig={onLoadConfig}
        onSaveConfig={onSaveConfig}
        onExportConfigs={onExportConfigs}
        onImportConfigs={onImportConfigs}
        saveRequest={saveRequest}
      />
    </div>
  );
}

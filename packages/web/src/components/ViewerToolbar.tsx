import type { Config, SortBy, Speaker } from "@popcaster/shared";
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
  return (
    <div className="bubble-toolbar">
      {savedPosition && onResume && (
        <div className="resume-banner">
          <span>Resume from last position?</span>
          <button type="button" className="btn btn-small" onClick={onResume}>
            ▶ Resume
          </button>
          <button type="button" className="btn btn-small" onClick={onDismissSavedPosition} aria-label="Dismiss resume">
            ✗
          </button>
        </div>
      )}
      <label className="sort-select">
        Sort:
        <select value={sortBy} onChange={(e) => onSortChange(e.target.value as SortBy)} aria-label="Sort bubbles">
          <option value="timestamp">Timestamp</option>
          <option value="speaker">Speaker</option>
          <option value="topic">Topic</option>
          <option value="keyword">Keyword</option>
        </select>
      </label>

      <div className="speaker-toggles" role="group" aria-label="Speaker filters">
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
        <div className="topic-toggles" role="group" aria-label="Topic filters">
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
          ↺ Restore popped ({poppedCount})
        </button>
      )}
      <button type="button" className="btn btn-secondary" onClick={onExportText} aria-label="Export transcript">
        📄 Export text
      </button>
      {hasOriginalAudio && onExportAudio && (
        <button type="button" className="btn btn-secondary" onClick={onExportAudio} aria-label="Export audio">
          🔊 Export audio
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

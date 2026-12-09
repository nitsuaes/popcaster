import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Bubble as BubbleType, Popcast, SortBy, Config } from "@popcaster/shared";
import { nanoid } from "nanoid";
import { usePlayback } from "../hooks/usePlayback";
import { usePersistentState } from "../hooks/usePersistentState";
import { BubbleList } from "./BubbleList";
import { ViewerToolbar } from "./ViewerToolbar";
import { PlaybackBar } from "./PlaybackBar";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { buildBundle, bundleToJson, parseBundle } from "../lib/configBundle";
import type { BubbleState, BubbleStates } from "../state/viewer";
import { DEFAULT_BUBBLE_STATE } from "../state/viewer";

// ── Export helpers ────────────────────────────────────────
function formatTimestamp(ms: number): string {
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${milli.toString().padStart(3, "0")}`;
}

// Exports exactly what the viewer shows: filters, popped bubbles, and the
// current sort order are all reflected (the server holds only the original).
function downloadTranscript(title: string, bubbles: BubbleType[]): void {
  const lines = [
    `# ${title}`,
    ``,
    ...bubbles.map((b) => `[${formatTimestamp(b.startOffsetMs)}] ${b.text}`),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9]/gi, "_")}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

interface Props {
  popcast: Popcast;
}

export function PopcastViewer({ popcast }: Props) {
  const storageKey = (suffix: string) => `popcaster:${suffix}:${popcast.id}`;

  const [sortBy, setSortBy] = usePersistentState<SortBy>(storageKey("sort"), "timestamp");
  const [blocklist, setBlocklist] = usePersistentState<string[]>(storageKey("blocklist"), []);
  const [bubbleStates, setBubbleStates] = usePersistentState<BubbleStates>(storageKey("bubbles"), {});
  const [activeSpeakerIds, setActiveSpeakerIds] = usePersistentState<string[]>(
    storageKey("speakers"),
    popcast.speakers.map((s) => s.id)
  );
  const [activeTopics, setActiveTopics] = usePersistentState<string[]>(
    storageKey("topics"),
    []
  );

  // Collect all unique topics from bubbles
  const allTopics = useMemo(() => {
    const topics = new Set<string>();
    for (const b of popcast.bubbles) {
      for (const t of b.topics) topics.add(t);
    }
    return [...topics].sort();
  }, [popcast.bubbles]);

  const activeTopicSet = useMemo(() => new Set(activeTopics), [activeTopics]);

  const speakerNameMap = useMemo(
    () => new Map(popcast.speakers.map((s) => [s.id, s.name])),
    [popcast.speakers]
  );

  const activeSpeakerSet = useMemo(() => {
    const valid = new Set(popcast.speakers.map((s) => s.id));
    return new Set(activeSpeakerIds.filter((id) => valid.has(id)));
  }, [activeSpeakerIds, popcast.speakers]);

  // ── Derive the visible, ordered stream ──────────────────
  const orderedVisible = useMemo(() => {
    const lowerBlocked = blocklist.map((kw) => kw.toLowerCase());

    let list = popcast.bubbles.filter((b) => {
      if (!activeSpeakerSet.has(b.speakerId)) return false;
      if (activeTopicSet.size > 0 && !b.topics.some((t) => activeTopicSet.has(t))) return false;
      const text = b.text.toLowerCase();
      if (lowerBlocked.some((kw) => text.includes(kw))) return false;
      const state = bubbleStates[b.id];
      if (state?.played && !state.pinned) return false; // popped
      return true;
    });

    const byTime = (a: BubbleType, b: BubbleType) => a.startOffsetMs - b.startOffsetMs;
    const nameOf = (b: BubbleType) => speakerNameMap.get(b.speakerId) ?? b.speakerId;

    switch (sortBy) {
      case "speaker":
        list = [...list].sort((a, b) => nameOf(a).localeCompare(nameOf(b)) || byTime(a, b));
        break;
      case "topic":
        list = [...list].sort(
          (a, b) => (a.topics[0] ?? "").localeCompare(b.topics[0] ?? "") || byTime(a, b)
        );
        break;
      case "keyword":
        list = [...list].sort(
          (a, b) => (a.keywords[0]?.value ?? "").localeCompare(b.keywords[0]?.value ?? "") || byTime(a, b)
        );
        break;
      case "custom":
        break; // keep source order
      case "timestamp":
      default:
        list = [...list].sort(byTime);
    }

    return list;
  }, [popcast.bubbles, activeSpeakerSet, blocklist, bubbleStates, sortBy, speakerNameMap]);

  const poppedCount = useMemo(
    () =>
      popcast.bubbles.filter((b) => {
        const state = bubbleStates[b.id];
        return state?.played && !state.pinned;
      }).length,
    [popcast.bubbles, bubbleStates]
  );

  // ── Keyboard focus within the stream ────────────────────
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [showHelp, setShowHelp] = useState(false);
  const [saveRequest, setSaveRequest] = useState(0);
  const focusedId = focusedIdx >= 0 ? (orderedVisible[focusedIdx]?.id ?? null) : null;

  // Filters and pops can shrink the stream; keep the pointer inside it.
  useEffect(() => {
    setFocusedIdx((i) => (i < 0 ? i : Math.min(i, orderedVisible.length - 1)));
  }, [orderedVisible.length]);

  // ── Playback ────────────────────────────────────────────
  const { supported, playingId, activeSource, play, cancel, setOnEnd, hasOriginalAudio } = usePlayback(popcast.audioUrl);
  const queueRef = useRef<string[] | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [savedPosition, setSavedPosition] = useState<{ bubbleId: string; timeMs: number } | null>(() => {
    const key = storageKey("playback");
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : null;
  });

  // Update playback position on every play/pause event
  useEffect(() => {
    if (!playingId) {
      setSavedPosition(null);
      return;
    }
    const key = storageKey("playback");
    localStorage.setItem(key, JSON.stringify({ bubbleId: playingId, timeMs: 0 }));
  }, [playingId, storageKey]);

  const markPlayed = useCallback(
    (id: string) => {
      setBubbleStates((prev) => {
        const current = prev[id] ?? DEFAULT_BUBBLE_STATE;
        if (current.played) return prev;
        return { ...prev, [id]: { ...current, played: true } };
      });
    },
    [setBubbleStates]
  );

  const advance = useCallback(() => {
    const queue = queueRef.current;
    if (!queue || queue.length === 0) {
      queueRef.current = null;
      setIsAutoPlaying(false);
      return;
    }
    const nextId = queue.shift()!;
    const bubble = popcast.bubbles.find((b) => b.id === nextId);
    if (!bubble) {
      advance();
      return;
    }
    play(nextId, bubble.text, { startOffsetMs: bubble.startOffsetMs, durationMs: bubble.durationMs }, popcast.id);
  }, [popcast.bubbles, popcast.id, play]);

  // Each finished utterance pops its bubble, then the queue (if any) advances.
  useEffect(() => {
    setOnEnd((id) => {
      markPlayed(id);
      if (queueRef.current) {
        setProgress((p) => ({ ...p, done: Math.min(p.done + 1, p.total) }));
        advance();
      }
    });
    return () => setOnEnd(null);
  }, [setOnEnd, markPlayed, advance]);

  // Switching popcasts stops any in-flight speech.
  useEffect(() => {
    return () => {
      queueRef.current = null;
    };
  }, [popcast.id]);

  const playSingle = useCallback(
    (bubble: BubbleType) => {
      if (!supported) return;
      queueRef.current = null;
      setIsAutoPlaying(false);
      setSavedPosition(null);
      play(bubble.id, bubble.text, { startOffsetMs: bubble.startOffsetMs, durationMs: bubble.durationMs }, popcast.id);
    },
    [supported, play, popcast.id]
  );

  const resumePlayback = useCallback(() => {
    if (!supported || !savedPosition) return;
    const bubble = popcast.bubbles.find((b) => b.id === savedPosition.bubbleId);
    if (!bubble) {
      setSavedPosition(null);
      return;
    }
    queueRef.current = null;
    setIsAutoPlaying(false);
    play(bubble.id, bubble.text, { startOffsetMs: bubble.startOffsetMs, durationMs: bubble.durationMs }, popcast.id);
  }, [supported, savedPosition, popcast.bubbles, popcast.id, play]);

  const playAll = useCallback(() => {
    if (!supported) return;
    const ids = orderedVisible.map((b) => b.id);
    if (ids.length === 0) return;
    queueRef.current = ids;
    setIsAutoPlaying(true);
    setProgress({ done: 0, total: ids.length });
    advance();
  }, [supported, orderedVisible, advance]);

  const stop = useCallback(() => {
    queueRef.current = null;
    setIsAutoPlaying(false);
    cancel();
  }, [cancel]);

  const togglePin = useCallback(
    (bubble: BubbleType) => {
      setBubbleStates((prev) => {
        const current: BubbleState = prev[bubble.id] ?? DEFAULT_BUBBLE_STATE;
        return { ...prev, [bubble.id]: { ...current, pinned: !current.pinned } };
      });
    },
    [setBubbleStates]
  );

  const toggleSpeaker = useCallback(
    (id: string) => {
      setActiveSpeakerIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return [...next];
      });
    },
    [setActiveSpeakerIds]
  );

  const toggleTopic = useCallback(
    (topic: string) => {
      setActiveTopics((prev) => {
        const next = new Set(prev);
        if (next.has(topic)) next.delete(topic);
        else next.add(topic);
        return [...next];
      });
    },
    [setActiveTopics]
  );

  const restorePopped = useCallback(() => {
    setBubbleStates((prev) => {
      let changed = false;
      const next: BubbleStates = {};
      for (const [id, state] of Object.entries(prev)) {
        if (state.played && !state.pinned) {
          next[id] = { ...state, played: false };
          changed = true;
        } else {
          next[id] = state;
        }
      }
      return changed ? next : prev;
    });
  }, [setBubbleStates]);

  const nowPlayingText = playingId
    ? (popcast.bubbles.find((b) => b.id === playingId)?.text ?? null)
    : null;

  const handleExportText = useCallback(() => {
    downloadTranscript(popcast.title, orderedVisible);
  }, [popcast.title, orderedVisible]);

  const handleExportAudio = useCallback(async () => {
    const segments = orderedVisible.map((b) => ({
      startMs: b.startOffsetMs,
      durationMs: b.durationMs,
    }));
    try {
      const res = await fetch(`/api/popcasts/${popcast.id}/export/audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segments }),
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${popcast.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_export.wav`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Audio export failed:", err);
    }
  }, [popcast.id, popcast.title, orderedVisible]);

  // ── Config save/load ────────────────────────────────────
  const [configs, setConfigs] = useState<Config[]>(popcast.configs ?? []);

  const handleLoadConfig = useCallback((config: Config) => {
    setSortBy(config.sortBy);
    setBlocklist(config.blocklist);
    // Apply speaker filters
    const included = config.speakerFilters
      .filter((f) => f.mode === "include")
      .map((f) => f.speakerId);
    const excluded = config.speakerFilters
      .filter((f) => f.mode === "exclude")
      .map((f) => f.speakerId);
    if (included.length > 0) {
      setActiveSpeakerIds(included);
    } else if (excluded.length > 0) {
      setActiveSpeakerIds(popcast.speakers.map((s) => s.id).filter((id) => !excluded.includes(id)));
    }
    // Apply topic filters
    const topicIncluded = config.topicFilters
      .filter((f) => f.mode === "include")
      .map((f) => f.topic);
    const topicExcluded = config.topicFilters
      .filter((f) => f.mode === "exclude")
      .map((f) => f.topic);
    if (topicIncluded.length > 0) {
      setActiveTopics(topicIncluded);
    } else if (topicExcluded.length > 0) {
      setActiveTopics(allTopics.filter((t) => !topicExcluded.includes(t)));
    } else {
      setActiveTopics([]);
    }
  }, [setSortBy, setBlocklist, setActiveSpeakerIds, setActiveTopics, popcast.speakers, allTopics]);

  const handleSaveConfig = useCallback(async (name: string) => {
    const newConfig: Config = {
      id: nanoid(),
      name,
      sortBy,
      speakerFilters: popcast.speakers.map((s) => ({
        speakerId: s.id,
        mode: activeSpeakerSet.has(s.id) ? "include" as const : "exclude" as const,
      })),
      topicFilters: allTopics.map((t) => ({
        topic: t,
        mode: activeTopicSet.has(t) ? "include" as const : "exclude" as const,
      })),
      blocklist,
    };
    const updated = [...configs, newConfig];
    setConfigs(updated);

    // Persist to API
    try {
      await fetch(`/api/popcasts/${popcast.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configs: updated }),
      });
    } catch (err) {
      console.error("Failed to save config:", err);
    }
  }, [sortBy, activeSpeakerSet, activeTopicSet, allTopics, blocklist, configs, popcast.id, popcast.speakers]);

  // ── Config sharing ──────────────────────────────────────
  const handleExportConfigs = useCallback(() => {
    const blob = new Blob([bundleToJson(buildBundle(popcast, configs))], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${popcast.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_configs.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [popcast, configs]);

  /** Returns a one-line summary for the panel; throws with a readable message on failure. */
  const handleImportConfigs = useCallback(
    async (text: string): Promise<string> => {
      const { configs: incoming, droppedSpeakerRules, unmatchedTopicRules } = parseBundle(text, popcast);
      const updated = [...configs, ...incoming];
      setConfigs(updated);
      try {
        const res = await fetch(`/api/popcasts/${popcast.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ configs: updated }),
        });
        if (!res.ok) throw new Error(`server responded ${res.status}`);
      } catch (err) {
        setConfigs(configs); // nothing landed server-side, so don't pretend it did
        throw new Error(
          `couldn't save the imported configs (${err instanceof Error ? err.message : "network error"})`
        );
      }
      const notes = [`${incoming.length} config${incoming.length === 1 ? "" : "s"} imported`];
      if (droppedSpeakerRules > 0) {
        notes.push(
          `${droppedSpeakerRules} speaker rule${droppedSpeakerRules === 1 ? "" : "s"} skipped (no speaker with that name here)`
        );
      }
      if (unmatchedTopicRules > 0) {
        notes.push(
          `${unmatchedTopicRules} topic rule${unmatchedTopicRules === 1 ? "" : "s"} name no topic here — loading it may hide every bubble`
        );
      }
      return notes.join(" · ");
    },
    [popcast, configs]
  );

  // ── Keyboard shortcuts ──────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return; // typing wins
      }

      const key = e.key;
      if (key === "?") {
        e.preventDefault();
        setShowHelp((v) => !v);
        return;
      }
      if (key === "Escape") {
        if (showHelp) setShowHelp(false);
        else setFocusedIdx(-1);
        return;
      }
      if (showHelp) return;
      // A modal elsewhere on the page (e.g. the metadata editor) owns the keyboard.
      if (document.querySelector('[aria-modal="true"]')) return;

      const bubble = focusedIdx >= 0 ? orderedVisible[focusedIdx] : undefined;

      switch (key) {
        case "j":
        case "ArrowDown":
          e.preventDefault();
          setFocusedIdx(
            focusedIdx < 0 ? 0 : Math.min(focusedIdx + 1, orderedVisible.length - 1)
          );
          return;
        case "k":
        case "ArrowUp":
          e.preventDefault();
          setFocusedIdx(focusedIdx < 0 ? orderedVisible.length - 1 : Math.max(focusedIdx - 1, 0));
          return;
        case " ":
        case "Enter": {
          // Space/Enter belong to whatever control already has DOM focus.
          if (target instanceof HTMLElement && target.closest("button, a, [tabindex]")) return;
          e.preventDefault();
          if (bubble) {
            playSingle(bubble);
          } else if (isAutoPlaying) {
            stop();
          } else {
            playAll();
          }
          return;
        }
        case "a":
        case "A":
          e.preventDefault();
          if (isAutoPlaying) stop();
          else playAll();
          return;
        case "p":
        case "P":
          if (bubble) {
            e.preventDefault();
            togglePin(bubble);
          }
          return;
        case "x":
        case "X":
          if (bubble) {
            e.preventDefault();
            markPlayed(bubble.id);
          }
          return;
        case "r":
        case "R":
          if (poppedCount > 0) {
            e.preventDefault();
            restorePopped();
          }
          return;
        case "s":
        case "S":
          e.preventDefault();
          setSaveRequest((n) => n + 1);
          return;
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    focusedIdx,
    orderedVisible,
    showHelp,
    isAutoPlaying,
    poppedCount,
    playSingle,
    playAll,
    stop,
    togglePin,
    markPlayed,
    restorePopped,
  ]);

  return (
    <div className="popcast-viewer">
      <ViewerToolbar
        sortBy={sortBy}
        onSortChange={setSortBy}
        speakers={popcast.speakers}
        activeSpeakerIds={activeSpeakerSet}
        onToggleSpeaker={toggleSpeaker}
        allTopics={allTopics}
        activeTopics={activeTopicSet}
        onToggleTopic={toggleTopic}
        blocklist={blocklist}
        onBlocklistChange={setBlocklist}
        poppedCount={poppedCount}
        onRestorePopped={restorePopped}
        onExportText={handleExportText}
        onExportAudio={handleExportAudio}
        hasOriginalAudio={hasOriginalAudio}
        configs={configs}
        onLoadConfig={handleLoadConfig}
        onSaveConfig={handleSaveConfig}
        onExportConfigs={handleExportConfigs}
        onImportConfigs={handleImportConfigs}
        saveRequest={saveRequest}
        savedPosition={savedPosition}
        onResume={resumePlayback}
        onDismissSavedPosition={() => setSavedPosition(null)}
      />

      <BubbleList
        bubbles={orderedVisible}
        speakers={popcast.speakers}
        states={bubbleStates}
        playingId={playingId}
        onPlay={playSingle}
        onTogglePin={togglePin}
        focusedId={focusedId}
        emptyMessage={
          poppedCount > 0
            ? "All matching bubbles have popped. Use “Restore popped” to bring them back."
            : "No bubbles match the current filters."
        }
      />

      <PlaybackBar
        supported={supported}
        isAutoPlaying={isAutoPlaying}
        progress={progress}
        nowPlayingText={nowPlayingText}
        canPlayAll={orderedVisible.length > 0}
        activeSource={activeSource}
        hasOriginalAudio={hasOriginalAudio}
        onPlayAll={playAll}
        onStop={stop}
        onShowShortcuts={() => setShowHelp(true)}
      />

      {showHelp && <ShortcutsHelp onClose={() => setShowHelp(false)} />}
    </div>
  );
}

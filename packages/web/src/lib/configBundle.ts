import type { Config, Popcast, SortBy, SpeakerFilter, TopicFilter } from "@popcaster/shared";
import { nanoid } from "nanoid";

/**
 * Shared-config format: a popcast's saved configs as a portable JSON file.
 *
 * Speaker filters reference speaker *ids*, which are per-popcast, so the bundle
 * also records the ids' display names. On import we match by name and drop any
 * rule that has no counterpart in the target popcast.
 */

export const CONFIG_BUNDLE_KIND = "popcaster-configs";
export const CONFIG_BUNDLE_VERSION = 1;

const SORT_VALUES: SortBy[] = ["timestamp", "speaker", "topic", "keyword", "custom"];

interface BundleSpeaker {
  id: string;
  name: string;
}

export interface ConfigBundle {
  kind: typeof CONFIG_BUNDLE_KIND;
  version: number;
  exportedAt?: string;
  source?: { title: string; speakers: BundleSpeaker[] };
  configs: Config[];
}

export function buildBundle(popcast: Popcast, configs: Config[]): ConfigBundle {
  return {
    kind: CONFIG_BUNDLE_KIND,
    version: CONFIG_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    source: {
      title: popcast.title,
      speakers: popcast.speakers.map((s) => ({ id: s.id, name: s.name })),
    },
    configs,
  };
}

export function bundleToJson(bundle: ConfigBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export interface ImportResult {
  configs: Config[];
  /** Rules we couldn't carry over because no local speaker shares the name. */
  droppedSpeakerRules: number;
  /** Kept, but they match nothing here — an include rule like this hides the whole stream. */
  unmatchedTopicRules: number;
}

export function parseBundle(raw: string, target: Popcast): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("that file isn't valid JSON");
  }

  const list = extractConfigList(parsed);
  if (list === null) {
    throw new Error(`expected a ${CONFIG_BUNDLE_KIND} file or an array of configs`);
  }
  if (list.length === 0) throw new Error("the file contains no configs");

  // exported id -> local id, via the names recorded in the bundle.
  const idToLocalId = new Map<string, string>();
  const nameToLocalId = new Map<string, string>();
  for (const s of target.speakers) {
    nameToLocalId.set(s.name.trim().toLowerCase(), s.id);
  }
  const source = (parsed as Partial<ConfigBundle>)?.source;
  if (Array.isArray(source?.speakers)) {
    for (const s of source.speakers) {
      if (typeof s?.id !== "string" || typeof s?.name !== "string") continue;
      const local = nameToLocalId.get(s.name.trim().toLowerCase());
      if (local) idToLocalId.set(s.id, local);
    }
  }
  // A round trip within the same popcast has matching ids already.
  for (const s of target.speakers) {
    if (!idToLocalId.has(s.id)) idToLocalId.set(s.id, s.id);
  }

  let droppedSpeakerRules = 0;
  let unmatchedTopicRules = 0;
  const localTopics = new Set<string>();
  for (const b of target.bubbles) for (const t of b.topics) localTopics.add(t);
  const taken = new Set(target.configs.map((c) => c.name));
  const configs: Config[] = [];

  for (const entry of list) {
    const cfg = normalizeConfig(entry);
    if (!cfg) continue;

    const remapped: SpeakerFilter[] = [];
    for (const rule of cfg.speakerFilters) {
      const local = idToLocalId.get(rule.speakerId);
      if (local) remapped.push({ ...rule, speakerId: local });
      else droppedSpeakerRules += 1;
    }
    cfg.speakerFilters = remapped;

    // Topic rules are kept as-is (topics are plain names, and the target may be
    // re-tagged later), but an include rule that matches nothing here would
    // silently empty the stream, so surface it.
    for (const rule of cfg.topicFilters) {
      if (rule.mode === "include" && !localTopics.has(rule.topic)) unmatchedTopicRules += 1;
    }

    let name = cfg.name;
    if (taken.has(name)) {
      let n = 2;
      while (taken.has(`${cfg.name} (${n})`)) n += 1;
      name = `${cfg.name} (${n})`;
    }
    taken.add(name);
    configs.push({ ...cfg, name, id: nanoid(), isPreset: false });
  }

  if (configs.length === 0) throw new Error("no usable configs in that file");
  return { configs, droppedSpeakerRules, unmatchedTopicRules };
}

// ── internals ──────────────────────────────────────────────

function extractConfigList(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as ConfigBundle).configs)) {
    return (parsed as ConfigBundle).configs;
  }
  return null;
}

function normalizeConfig(entry: unknown): Config | null {
  if (!entry || typeof entry !== "object") return null;
  const raw = entry as Partial<Config> & Record<string, unknown>;
  if (typeof raw.name !== "string" || !raw.name.trim()) return null;

  const sortBy = SORT_VALUES.includes(raw.sortBy as SortBy) ? (raw.sortBy as SortBy) : "timestamp";

  return {
    id: typeof raw.id === "string" ? raw.id : nanoid(),
    name: raw.name.trim().slice(0, 80),
    sortBy,
    speakerFilters: Array.isArray(raw.speakerFilters)
      ? raw.speakerFilters.filter(
          (f): f is SpeakerFilter =>
            !!f && typeof f.speakerId === "string" && (f.mode === "include" || f.mode === "exclude"),
        )
      : [],
    topicFilters: Array.isArray(raw.topicFilters)
      ? raw.topicFilters.filter(
          (f): f is TopicFilter => !!f && typeof f.topic === "string" && (f.mode === "include" || f.mode === "exclude"),
        )
      : [],
    blocklist: Array.isArray(raw.blocklist)
      ? raw.blocklist.filter((k): k is string => typeof k === "string" && !!k.trim()).map((k) => k.trim().toLowerCase())
      : [],
    ...(Array.isArray(raw.customOrder)
      ? { customOrder: raw.customOrder.filter((x): x is string => typeof x === "string") }
      : {}),
    isPreset: false,
  };
}

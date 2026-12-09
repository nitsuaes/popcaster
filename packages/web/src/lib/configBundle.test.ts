import { describe, expect, test } from "bun:test";
import type { Config, Popcast } from "@popcaster/shared";
import { buildBundle, bundleToJson, parseBundle } from "./configBundle";

function makePopcast(overrides: Partial<Popcast> = {}): Popcast {
  return {
    id: "p1",
    title: "Source",
    source: "converted",
    schemaVersion: "1.0.0",
    createdAt: "2026-12-08T00:00:00.000Z",
    speakers: [
      { id: "spk-a", name: "Host" },
      { id: "spk-b", name: "Guest" },
    ],
    bubbles: [],
    configs: [],
    ...overrides,
  } as Popcast;
}

const studyMode: Config = {
  id: "cfg-1",
  name: "Study Mode",
  sortBy: "topic",
  speakerFilters: [
    { speakerId: "spk-a", mode: "include" },
    { speakerId: "spk-b", mode: "exclude" },
  ],
  topicFilters: [{ topic: "politics", mode: "exclude" }],
  blocklist: ["Spoiler", " "],
};

describe("buildBundle + parseBundle", () => {
  test("round-trips into the same popcast", () => {
    const json = bundleToJson(buildBundle(makePopcast(), [studyMode]));
    const result = parseBundle(json, makePopcast());

    expect(result.configs).toHaveLength(1);
    expect(result.droppedSpeakerRules).toBe(0);
    expect(result.configs[0].speakerFilters.map((f) => f.speakerId)).toEqual(["spk-a", "spk-b"]);
    expect(result.configs[0].topicFilters).toHaveLength(1);
    // ids are regenerated so an import can't collide with an existing config
    expect(result.configs[0].id).not.toBe("cfg-1");
  });

  test("blocklist entries are trimmed, lowercased and non-empty", () => {
    const json = bundleToJson(buildBundle(makePopcast(), [studyMode]));
    const result = parseBundle(json, makePopcast());
    expect(result.configs[0].blocklist).toEqual(["spoiler"]);
  });

  test("remaps speaker rules by name across popcasts", () => {
    const json = bundleToJson(buildBundle(makePopcast(), [studyMode]));
    const target = makePopcast({
      speakers: [
        { id: "spk-x", name: "host" }, // matched case-insensitively
        { id: "spk-y", name: "Nobody" },
      ],
    });

    const result = parseBundle(json, target);
    expect(result.configs[0].speakerFilters).toEqual([{ speakerId: "spk-x", mode: "include" }]);
    expect(result.droppedSpeakerRules).toBe(1);
  });

  test("disambiguates a config name that already exists", () => {
    const json = bundleToJson(buildBundle(makePopcast(), [studyMode]));
    const target = makePopcast({ configs: [{ ...studyMode, id: "existing", name: "Study Mode" }] });

    expect(parseBundle(json, target).configs[0].name).toBe("Study Mode (2)");
  });

  test("accepts a bare array of configs", () => {
    const result = parseBundle(JSON.stringify([studyMode]), makePopcast());
    expect(result.configs[0].name).toBe("Study Mode");
  });

  test("sanitizes unknown values instead of trusting the file", () => {
    const result = parseBundle(
      JSON.stringify([{ name: "X", sortBy: "alphabetical", speakerFilters: "nope", blocklist: null }]),
      makePopcast()
    );
    expect(result.configs[0].sortBy).toBe("timestamp");
    expect(result.configs[0].speakerFilters).toEqual([]);
    expect(result.configs[0].blocklist).toEqual([]);
  });

  test("flags include-topic rules that name no topic in the target", () => {
    const withTopicInclude: Config = {
      ...studyMode,
      topicFilters: [
        { topic: "hypertext", mode: "include" },
        { topic: "politics", mode: "exclude" },
      ],
    };
    const json = bundleToJson(buildBundle(makePopcast(), [withTopicInclude]));
    const target = makePopcast({
      bubbles: [
        {
          id: "b1",
          speakerId: "spk-a",
          text: "x",
          startOffsetMs: 0,
          durationMs: 1,
          keywords: [],
          topics: ["hypertext"],
        },
      ],
    });
    expect(parseBundle(json, target).unmatchedTopicRules).toBe(0);

    // "hypertext" doesn't exist here, and an include rule like that empties the stream.
    expect(parseBundle(json, makePopcast()).unmatchedTopicRules).toBe(1);
  });

  test("rejects unusable files with a readable message", () => {
    expect(() => parseBundle("{not json", makePopcast())).toThrow("valid JSON");
    expect(() => parseBundle(JSON.stringify({ hello: "world" }), makePopcast())).toThrow(
      "expected a popcaster-configs file"
    );
    expect(() => parseBundle(JSON.stringify({ configs: [] }), makePopcast())).toThrow("no configs");
    expect(() => parseBundle(JSON.stringify([{ sortBy: "topic" }]), makePopcast())).toThrow(
      "no usable configs"
    );
  });
});

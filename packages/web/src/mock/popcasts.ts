import type { Popcast } from "@popcaster/shared";

/**
 * Mock popcast data for prototyping the UI without a backend.
 * Replace with real API calls when ready.
 */
export const mockPopcast: Popcast = {
  id: "mock-001",
  title: "The Future of Non-Linear Media",
  description: "A sample conversation about how podcasts could work as interactive, explorable content.",
  source: "converted",
  schemaVersion: "1.0.0",
  createdAt: new Date().toISOString(),
  speakers: [
    { id: "s1", name: "Alex", color: "#6366f1" },
    { id: "s2", name: "Jordan", color: "#ec4899" },
  ],
  bubbles: [
    {
      id: "b1",
      speakerId: "s1",
      text: "Welcome everyone to today's episode. I'm Alex, and we're talking about something I think is genuinely exciting — non-linear podcasting.",
      startOffsetMs: 0,
      durationMs: 5200,
      keywords: [{ value: "introduction", source: "auto", score: 0.9 }],
      topics: ["meta"],
    },
    {
      id: "b2",
      speakerId: "s2",
      text: "Yeah, so the idea is basically that instead of listening to a podcast like you would a song — start to finish, no skipping — what if each statement was its own object?",
      startOffsetMs: 5500,
      durationMs: 6800,
      keywords: [{ value: "concept", source: "auto", score: 0.85 }],
      topics: ["core-idea"],
    },
    {
      id: "b3",
      speakerId: "s1",
      text: "Right. Think of it like Hypertext Markup — HTML gave us clickable links between documents. What if we did that for audio utterances?",
      startOffsetMs: 12500,
      durationMs: 4200,
      keywords: [{ value: "hypertext", source: "manual" }, { value: "analogy", source: "manual" }],
      topics: ["core-idea", "inspiration"],
    },
    {
      id: "b4",
      speakerId: "s2",
      text: "Exactly. And inspired by Pop-Up Video from VH1 in the '90s — those fun fact bubbles that appeared over the video. Except here, you control them. You can click one to hear it, pin ones you want to keep visible, or filter out topics you don't care about.",
      startOffsetMs: 17000,
      durationMs: 8100,
      keywords: [{ value: "Pop-Up Video", source: "auto", score: 0.95 }],
      topics: ["inspiration", "UX"],
    },
    {
      id: "b5",
      speakerId: "s1",
      text: "So the consumption model changes completely. Instead of being passive — just sitting through a 45-minute episode — you can jump to specific points, reorder conversations, skip speakers you find boring...",
      startOffsetMs: 25500,
      durationMs: 6300,
      keywords: [{ value: "consumption", source: "auto" }, { value: "interactivity", source: "manual" }],
      topics: ["UX", "value-prop"],
    },
    {
      id: "b6",
      speakerId: "s2",
      text: "And here's where it gets interesting for creators. If someone only cares about the technical deep-dive section, they can filter to just that. Or if they want to hear all of Jordan's points in sequence, they can sort by speaker.",
      startOffsetMs: 32000,
      durationMs: 6500,
      keywords: [{ value: "creator", source: "auto" }, { value: "filtering", source: "manual" }],
      topics: ["value-prop", "features"],
    },
    {
      id: "b7",
      speakerId: "s1",
      text: "There's also the sharing angle. Configurations — your blocklists, filters, custom orderings — those become shareable. Someone could send you a link to 'the study mode version' of a podcast.",
      startOffsetMs: 38800,
      durationMs: 5400,
      keywords: [{ value: "sharing", source: "auto" }, { value: "configurations", source: "manual" }],
      topics: ["social", "features"],
    },
    {
      id: "b8",
      speakerId: "s2",
      text: "The technical challenge, obviously, is getting good segmentation. Whisper does transcription well, but splitting by speaker and knowing where one thought ends and another begins — that's harder.",
      startOffsetMs: 44500,
      durationMs: 5800,
      keywords: [{ value: "Whisper", source: "auto", score: 0.9 }, { value: "segmentation", source: "manual" }],
      topics: ["technical", "challenges"],
    },
    {
      id: "b9",
      speakerId: "s1",
      text: "True. But even imperfect segmentation gives you value. You can always edit bubbles afterward — merge two that got split too early, or adjust timestamps manually.",
      startOffsetMs: 50500,
      durationMs: 4700,
      keywords: [{ value: "editing", source: "manual" }, { value: "imperfection", source: "manual" }],
      topics: ["technical", "workflow"],
    },
    {
      id: "b10",
      speakerId: "s2",
      text: "Alright, I think that's enough meta-conversation about popcasts for now. Let's actually build one.",
      startOffsetMs: 55500,
      durationMs: 3200,
      keywords: [{ value: "call-to-action", source: "manual" }],
      topics: ["meta"],
    },
  ],
  configs: [
    {
      id: "cfg-default",
      name: "Default",
      sortBy: "timestamp",
      speakerFilters: [],
      topicFilters: [],
      blocklist: [],
    },
  ],
  defaultConfigId: "cfg-default",
};

// Export as default for easy imports
export default mockPopcast;

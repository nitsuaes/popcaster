/** Runtime validation for shared types — catches schema mismatches at boundaries */

import type { Popcast } from "./types/popcast.js";
import type { Bubble as BubbleType } from "./types/bubble.js";

export class ValidationError extends Error {
  constructor(public readonly errors: string[]) {
    super(`Validation failed: ${errors.join(", ")}`);
    this.name = "ValidationError";
  }
}

/** Validate a single bubble object */
export function validateBubble(data: unknown): BubbleType {
  if (data === null || typeof data !== "object") {
    throw new ValidationError(["bubble must be an object"]);
  }

  const d = data as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof d.id !== "string" || d.id.length === 0) errors.push("id must be a non-empty string");
  if (typeof d.speakerId !== "string" || d.speakerId.length === 0) errors.push("speakerId must be a non-empty string");
  if (typeof d.text !== "string" || d.text.length === 0) errors.push("text must be a non-empty string");
  if (typeof d.startOffsetMs !== "number" || d.startOffsetMs < 0) errors.push("startOffsetMs must be a non-negative number");
  if (typeof d.durationMs !== "number" || d.durationMs <= 0) errors.push("durationMs must be a positive number");

  // keywords
  if (!Array.isArray(d.keywords)) {
    errors.push("keywords must be an array");
  } else {
    for (const kw of d.keywords) {
      if (kw && typeof kw === "object" && "value" in kw) {
        if (typeof (kw as Record<string, unknown>).value !== "string") {
          errors.push("each keyword must have a string 'value'");
        }
      }
    }
  }

  // topics
  if (!Array.isArray(d.topics)) errors.push("topics must be an array");

  // optional booleans
  if (d.pinned !== undefined && typeof d.pinned !== "boolean") errors.push("pinned must be boolean");
  if (d.played !== undefined && typeof d.played !== "boolean") errors.push("played must be boolean");

  if (errors.length > 0) throw new ValidationError(errors);

  return {
    id: d.id as string,
    speakerId: d.speakerId as string,
    text: d.text as string,
    startOffsetMs: d.startOffsetMs as number,
    durationMs: d.durationMs as number,
    keywords: (d.keywords ?? []) as BubbleType["keywords"],
    topics: (d.topics ?? []) as string[],
    pinned: d.pinned as boolean | undefined,
    played: d.played as boolean | undefined,
  };
}

/** Validate a complete popcast document */
export function validatePopcast(data: unknown): Popcast {
  if (data === null || typeof data !== "object") {
    throw new ValidationError(["popcast must be an object"]);
  }

  const d = data as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof d.id !== "string" || d.id.length === 0) errors.push("id required");
  if (typeof d.title !== "string" || d.title.length === 0) errors.push("title required");
  if (!["recorded", "converted", "imported"].includes(d.source as string)) errors.push("source must be 'recorded', 'converted', or 'imported'");
  if (typeof d.schemaVersion !== "string") errors.push("schemaVersion required");
  if (typeof d.createdAt !== "string") errors.push("createdAt required");
  if (!Array.isArray(d.bubbles)) errors.push("bubbles must be an array");
  if (!Array.isArray(d.speakers)) errors.push("speakers must be an array");

  if (errors.length > 0) throw new ValidationError(errors);

  // Validate each bubble
  const validatedBubbles: BubbleType[] = [];
  for (let i = 0; i < (d.bubbles as unknown[]).length; i++) {
    try {
      validatedBubbles.push(validateBubble((d.bubbles as unknown[])[i]));
    } catch (e) {
      if (e instanceof ValidationError) {
        errors.push(`bubble[${i}]: ${e.errors.join(", ")}`);
      }
    }
  }

  if (errors.length > 0) throw new ValidationError(errors);

  return {
    id: d.id as string,
    title: d.title as string,
    description: (d.description as string) ?? undefined,
    source: d.source as Popcast["source"],
    schemaVersion: d.schemaVersion as string,
    createdAt: d.createdAt as string,
    audioUrl: (d.audioUrl as string) ?? undefined,
    speakers: (d.speakers ?? []) as Popcast["speakers"],
    bubbles: validatedBubbles,
    configs: (d.configs ?? []) as Popcast["configs"],
    defaultConfigId: (d.defaultConfigId as string) ?? undefined,
  };
}

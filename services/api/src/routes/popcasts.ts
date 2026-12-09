import { Hono } from "hono";
import type { CreatePopcastRequest, Popcast } from "@popcaster/shared";
import { insertPopcast, getPopcast, listPopcasts, deletePopcast } from "../db/index.js";
import { SCHEMA_VERSION } from "@popcaster/shared";

export const popcastRoutes = new Hono();

/** GET /api/popcasts — List all popcasts */
popcastRoutes.get("/", (c) => {
  const source = c.req.query("source");
  const limit = c.req.query("limit") ? parseInt(c.req.query("limit")!, 10) : undefined;
  const offset = c.req.query("offset") ? parseInt(c.req.query("offset")!, 10) : undefined;

  const popcasts = listPopcasts({ source, limit, offset });
  return c.json(popcasts);
});

/** POST /api/popcasts — Create a new popcast */
popcastRoutes.post("/", async (c) => {
  const body = (await c.req.json()) as CreatePopcastRequest;

  // Basic validation
  if (!body.title || !body.bubbles?.length) {
    return c.json({ error: "title and bubbles are required" }, 400);
  }

  const popcast = insertPopcast({
    title: body.title,
    description: body.description,
    source: body.source,
    schemaVersion: SCHEMA_VERSION,
    audioUrl: body.audioUrl,
    speakers: body.speakers ?? [],
    bubbles: body.bubbles,
    configs: body.configs ?? [],
    defaultConfigId: body.defaultConfigId,
  });

  return c.json({
    id: popcast.id,
    title: popcast.title,
    bubbleCount: popcast.bubbles.length,
    speakerCount: popcast.speakers.length,
    createdAt: popcast.createdAt,
  }, 201);
});

/** GET /api/popcasts/:id — Get a single popcast */
popcastRoutes.get("/:id", (c) => {
  const id = c.req.param("id");
  const popcast = getPopcast(id);

  if (!popcast) {
    return c.json({ error: "not found" }, 404);
  }

  return c.json(popcast);
});

/** DELETE /api/popcasts/:id — Delete a popcast */
popcastRoutes.delete("/:id", (c) => {
  const id = c.req.param("id");
  const deleted = deletePopcast(id);

  if (!deleted) {
    return c.json({ error: "not found" }, 404);
  }

  return c.json({ success: true });
});

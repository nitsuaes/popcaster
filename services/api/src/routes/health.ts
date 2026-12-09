import { Hono } from "hono";

export const healthRoute = new Hono();

/** GET /health — Basic health check */
healthRoute.get("/", (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: "0.1.0",
  });
});

import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { resolve } from "path";
import { listSessions, createSession, renameSession, killSession, getSocketPath, getDefaultShell } from "./sessions.ts";
import { proxyToTtyd } from "./proxy.ts";
import { killAllTtyd } from "./ttyd.ts";
import { freemem, totalmem, uptime } from "os";
import { readConfig, writeConfig } from "./config.ts";
import { isRunning } from "./activity.ts";

const app = new Hono();
const serverStartedAt = Date.now();

app.get("/api/sessions", async (c) => {
  const sessions = await listSessions();
  // Overlay activity-based running status
  const enriched = sessions.map((s) => ({
    ...s,
    status: isRunning(s.name) ? "running" as const : "idle" as const,
  }));
  return c.json(enriched);
});

app.post("/api/sessions", async (c) => {
  const body = await c.req.json<{ name: string }>();
  const result = await createSession(body.name);
  if (!result.ok) {
    return c.json({ error: result.error }, 400);
  }
  return c.json({ ok: true }, 201);
});

app.patch("/api/sessions/:name", async (c) => {
  const oldName = c.req.param("name");
  const body = await c.req.json<{ name: string }>();
  const result = await renameSession(oldName, body.name);
  if (!result.ok) {
    return c.json({ error: result.error }, 400);
  }
  return c.json({ ok: true });
});

app.delete("/api/sessions/:name", async (c) => {
  const name = c.req.param("name");
  const result = await killSession(name);
  if (!result.ok) {
    return c.json({ error: result.error }, 404);
  }
  return c.json({ ok: true });
});

app.get("/api/info", async (c) => {
  const sessions = await listSessions();
  const sessionDetails = sessions.map((s) => ({
    name: s.name,
    status: s.status,
    socketPath: getSocketPath(s.name),
  }));
  const total = totalmem();
  const free = freemem();
  return c.json({
    systemUptime: uptime() * 1000,
    serverStartedAt,
    serverUptime: Date.now() - serverStartedAt,
    memory: {
      total,
      free,
      used: total - free,
    },
    sessions: sessionDetails,
  });
});

app.get("/api/config", (c) => {
  const config = readConfig();
  return c.json({
    ...config,
    defaults: {
      shell: getDefaultShell(),
      startDir: process.env.HOME || "",
    },
  });
});

app.put("/api/config", async (c) => {
  const body = await c.req.json();
  const updated = writeConfig(body);
  return c.json(updated);
});

// In production, serve the built frontend
const frontendDist = resolve(import.meta.dir, "../../frontend/dist");
app.use("/*", serveStatic({ root: frontendDist }));
app.use("/*", serveStatic({ root: frontendDist, path: "/index.html" }));

const port = Number(process.env.PORT) || 3000;

// Track upstream proxy handlers per WebSocket
type WsData = { sessionName: string; handler: ReturnType<typeof proxyToTtyd> | null };

const server = Bun.serve<WsData>({
  port,
  fetch(req, server) {
    const url = new URL(req.url);

    // WebSocket upgrade for /term/:name
    if (url.pathname.startsWith("/term/")) {
      const sessionName = decodeURIComponent(url.pathname.slice("/term/".length));
      if (server.upgrade(req, { data: { sessionName, handler: null } })) {
        return undefined;
      }
      return new Response("WebSocket upgrade failed", { status: 400 });
    }

    // Everything else goes to Hono
    return app.fetch(req, server);
  },
  websocket: {
    open(ws) {
      const { sessionName } = ws.data;
      ws.data.handler = proxyToTtyd(
        sessionName,
        {
          send(data) {
            ws.send(data);
          },
          close() {
            ws.close();
          },
        },
        () => {
          // upstream closed
        },
      );
    },
    message(ws, message) {
      ws.data.handler?.onMessage(message);
    },
    close(ws) {
      ws.data.handler?.onClose();
    },
  },
});

console.log(`arbor-hub server listening on http://localhost:${server.port}`);

// Cleanup on exit
process.on("SIGINT", () => {
  killAllTtyd();
  process.exit(0);
});
process.on("SIGTERM", () => {
  killAllTtyd();
  process.exit(0);
});

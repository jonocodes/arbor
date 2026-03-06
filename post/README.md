# arbor-post

Lightweight HTTP event and status server for Arbor. Acts as the message bus between terminal sessions and the web UI. Any process inside a tmux session can post events. Any consumer (arbor-hub, a script, a human) can read them.

---

## What It Does

- Receives status and event messages via HTTP POST
- Stores current state per session in SQLite
- Serves current status to arbor-hub and other consumers
- Handles approval requests: receives a request, blocks until resolved, returns the decision

---

## Why It Exists

Terminal processes and web UIs live in different process spaces. A long-running agent inside tmux has no direct way to update a browser tab. Arbor-post is the bridge — a small always-running server that both sides can reach.

It is intentionally dumb. It stores what it receives and serves what it stored. It does not interpret events, does not know what Claude Code is, and does not care what kind of process is posting to it.

---

## API

### Status & Events

```
POST /msg
Body: { "session": "myapp-feature-auth", "event": "attention" }
Body: { "session": "myapp-feature-auth", "event": "idle" }
Body: { "session": "myapp-feature-auth", "event": "info", "data": "deployed to port 3001" }

GET /status
Returns: { "myapp-feature-auth": { "event": "attention", "updated_at": "..." }, ... }

GET /status/:session
Returns: { "event": "idle", "updated_at": "..." }
```

Events are freeform strings. Arbor-hub interprets `attention` and `idle` specially. All other events are stored and available but not currently surfaced in the UI. This allows future consumers to use arbor-post for their own event types without changing the server.

### Approvals

```
POST /approval/request
Body: { "session": "myapp-feature-auth", "action": "rm -rf ./dist", "context": "cleaning build dir" }
Returns: (blocks until resolved)
Returns: { "decision": "allow" } or { "decision": "deny" }

POST /approval/respond
Body: { "id": "<request-id>", "decision": "allow" }
Returns: { "ok": true }

GET /approval/pending
Returns: [ { "id": "...", "session": "...", "action": "...", "context": "...", "requested_at": "..." } ]
```

The `/approval/request` endpoint holds the HTTP connection open until `/approval/respond` is called with the matching ID. The requesting process (arbor-kit-mcp) blocks on this request. The responding process (currently a human typing in the terminal, later arbor-hub) calls respond.

---

## Storage

Single SQLite file at `~/.config/arbor/post.db`.

```sql
-- current status per session (upserted on each POST /msg)
CREATE TABLE session_status (
  session     TEXT PRIMARY KEY,
  event       TEXT NOT NULL,
  data        TEXT,
  updated_at  TEXT NOT NULL
);

-- pending and resolved approval requests
CREATE TABLE approvals (
  id           TEXT PRIMARY KEY,
  session      TEXT NOT NULL,
  action       TEXT NOT NULL,
  context      TEXT,
  decision     TEXT,          -- null until resolved
  requested_at TEXT NOT NULL,
  resolved_at  TEXT
);
```

No migrations needed at this scale. Schema is created on first run.

---

## Environment Variables

```env
ARBOR_POST_PORT=7842        # port to listen on
ARBOR_POST_DB=~/.config/arbor/post.db   # SQLite path
ARBOR_POST_TIMEOUT_MS=0     # approval request timeout, 0 = wait forever
```

---

## Posting from a Session

Via arbor-kit CLI (preferred):
```bash
arbor msg myapp-feature-auth attention
arbor msg myapp-feature-auth idle
arbor msg myapp-feature-auth info "tests passing"
```

Via curl (works without arbor-kit installed):
```bash
curl -s -X POST http://localhost:7842/msg \
  -H "Content-Type: application/json" \
  -d '{"session":"myapp-feature-auth","event":"attention"}'
```

Via environment variable (in session templates):
```bash
# template sets ARBOR_SESSION_ID and ARBOR_SERVER
arbor msg $ARBOR_SESSION_ID attention
```

---

## Graceful Degradation

If arbor-post is not running:
- Arbor-hub shows all sessions as idle (no status data available)
- `arbor msg` fails silently (logs a warning, exits 0)
- Approval requests fall back to blocking stdin in the terminal
- No session functionality is broken

Arbor-post is enhancement infrastructure, not core infrastructure.

---

## Dependencies

| Dependency | Purpose |
|---|---|
| Express | HTTP server |
| better-sqlite3 | SQLite |
| uuid | Approval request IDs |

Minimal by design. No message queue, no Redis, no WebSocket server. Plain HTTP polling from arbor-hub is sufficient at this scale.

---

## Future

- Push notifications: when an approval has been pending longer than a threshold, emit a Web Push notification to registered browsers
- WebSocket endpoint: allow arbor-hub to subscribe to status changes rather than poll
- Approval UI: surface pending approvals in arbor-hub so the user can respond from the browser rather than the terminal

These are additive — the current API does not need to change to support them.

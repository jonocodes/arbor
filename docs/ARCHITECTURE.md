# Arbor — Architecture

How the components connect and how data flows between them.

---

## Component Map

```
┌─────────────────────────────────────────────────────┐
│  Browser                                            │
│  arbor-hub frontend (Svelte + xterm.js)             │
└───────────────┬─────────────────────────────────────┘
                │ HTTP + WebSocket
┌───────────────▼─────────────────────────────────────┐
│  arbor-hub backend (Hono / Bun)                     │
│  - session list from tmux                           │
│  - ttyd process manager                             │
│  - pty activity tracker                             │
│  - WebSocket proxy to ttyd                          │
└───────┬───────────────────────┬─────────────────────┘
        │ reads                 │ spawns
┌───────▼──────┐        ┌───────▼──────┐
│    tmux      │        │     ttyd     │
│  (sessions)  │        │  (per tab)   │
└──────────────┘        └──────────────┘

┌─────────────────────────────────────────────────────┐
│  tmux session (any agent or plain shell)            │
│                                                     │
│  arbor-kit CLI calls:                               │
│    arbor deploy / port / memory / msg               │
│                    │                                │
│  arbor-kit-mcp:    │                                │
│    approval tool ──┘                                │
└──────────┬──────────────────────────────────────────┘
           │ HTTP POST
┌──────────▼──────────────────────────────────────────┐
│  arbor-post (Hono / Bun)                            │
│  - receives status events                           │
│  - holds approval requests                         │
│  - serves status to arbor-hub                      │
│  - SQLite                                           │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│  arbor-memory (library, used by arbor-kit)          │
│  - SQLite + sqlite-vec                              │
│  - fastembed (in-process)                           │
│  - global + per-project scopes                      │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│  Coolify (external, user-managed)                   │
│  - Docker Compose stack deployment                  │
│  - Traefik routing, per-stack networks              │
│  - arbor-kit calls Coolify REST API                 │
└─────────────────────────────────────────────────────┘
```

---

## Data Flows

### Opening a terminal session

```
user opens browser → arbor-hub frontend loads
frontend polls GET /api/sessions
  → backend runs tmux ls
  → returns list of named sessions with status
user clicks session tab
  → backend spawns ttyd: tmux attach -t <n>
  → frontend opens WebSocket to /term/<n>
  → backend proxies WebSocket ↔ ttyd
  → xterm.js renders terminal output
user types
  → xterm.js sends keystrokes over WebSocket
  → backend forwards to ttyd → tmux session
```

### Session status (running / idle)

```
tmux session produces output
  → ttyd reads from pty
  → backend activity tracker records timestamp
  → frontend polls GET /api/sessions every 2s
  → status: "running" if bytes seen within 3s, else "idle"
  → status dot updates in sidebar
```

### Attention status (future — requires arbor-post)

```
something inside session needs user input
  → arbor msg $ARBOR_SESSION_ID attention
  → HTTP POST to arbor-post /msg
  → arbor-hub polls arbor-post /status
  → amber dot appears on session tab
```

### LLM agent approval flow

```
Claude Code wants to run a command
  → calls arbor_approve MCP tool
  → arbor-kit-mcp POSTs to arbor-post /approval/request
  → arbor-kit-mcp prints approval prompt to terminal
  → blocks on stdin
user types decision in terminal (a/d/A/N)
  → arbor-kit-mcp POSTs to arbor-post /approval/respond
  → decision returned to Claude Code via MCP response
  → Claude proceeds or aborts
```

### Deploying a feature branch

```
agent or user runs: arbor deploy myapp --branch feature-auth
  → arbor-kit reads Coolify resource ID for myapp from SQLite
  → HTTP POST to Coolify API: trigger deployment
  → Coolify pulls branch, runs docker compose up
  → Coolify Traefik routes traffic (no port conflict)
  → arbor-kit prints deployment URL or status
```

### Memory search

```
agent runs: arbor memory search "how does auth work in myapp"
  → arbor-kit generates query embedding (fastembed, in-process)
  → sqlite-vec ANN search over stored embeddings
  → returns top-N chunks ranked by cosine similarity
  → agent reads results from stdout, uses as context
```

---

## Storage

All persistent state lives in SQLite. One file per component:

| File | Owner | Contents |
|---|---|---|
| `~/.config/arbor/arbor.db` | arbor-kit | profile, ports, project config, memory, vectors |
| `~/.config/arbor/post.db` | arbor-post | session status, approval requests |

Arbor-hub has no database — session state comes from tmux, activity state is in-process memory.

---

## Environment Variables

Components communicate their configuration via environment variables set by session templates:

| Variable | Set by | Used by | Purpose |
|---|---|---|---|
| `ARBOR_SERVER` | session template | arbor-kit, arbor-kit-mcp | arbor-post URL |
| `ARBOR_SESSION_ID` | session template | arbor-kit | current session name |
| `ARBOR_PROJECT` | session template | arbor-kit, arbor-memory | current project scope |

When unset, components degrade gracefully — network calls become no-ops, scoped memory falls back to global.

---

## Monorepo Layout

```
arbor/
  hub/
    src/
      server/         ← Hono backend (Bun)
      frontend/       ← Svelte + Vite + Tailwind
  post/
    src/
      server/         ← Hono backend (Bun)
                        SQLite via better-sqlite3
  kit/
    src/
      cli/            ← commander entry points
      core/           ← shared logic (ports, deploy, memory, profile)
  kit-mcp/
    src/              ← MCP server, imports kit/core
  memory/
    src/              ← sqlite-vec + fastembed, used as library by kit
  docs/
    ARCHITECTURE.md
    DECISIONS.md
  package.json
  pnpm-workspace.yaml
  README.md
```

---

## Dependency Graph

```
**arbor-hub → arbor-post** (optional)
**arbor-kit → arbor-memory** (library import)
**arbor-kit → arbor-post** (optional, for msg command)
**arbor-kit → Coolify API** (for deploy commands)
**arbor-kit-mcp → kit/core** (direct import)
**arbor-kit-mcp → arbor-post** (for approval requests)
```

Arbor-post and arbor-memory have no dependencies on other arbor packages. They are the foundation everything else builds on.

---

## Network Ports (defaults)

| Service | Port |
|---|---|
| arbor-hub | 3000 |
| arbor-post | 7842 |
| ttyd instances | 7900+ (one per open tab, ephemeral) |
| Vite dev server | 5173 |
| Coolify | user-configured |
# arbor-hub — Execution Plan

---

## Layout

```
┌──────────┬─────────────────────────────────┐
│ ≡ Arbor  │                                 │
│──────────│                                 │
│ ● myapp  │   terminal (xterm.js)           │
│   auth   │                                 │
│──────────│                                 │
│ ○ myapp  │                                 │
│   plain  │                                 │
│──────────│                                 │
│ + New    │                                 │
└──────────┴─────────────────────────────────┘
```

Collapsed sidebar:
```
┌───┬────────────────────────────────────────┐
│ ≡ │   terminal (xterm.js)                  │
│   │                                        │
│ ● │                                        │
│   │                                        │
│ ○ │                                        │
│   │                                        │
│ + │                                        │
└───┴────────────────────────────────────────┘
```

- Sidebar is collapsible — toggle button at top (≡)
- Collapsed state shows status dots and icons only, no names
- Expanded state shows session name + status dot + close button
- Active session is highlighted
- New session button at the bottom of the sidebar list
- On mobile: sidebar is hidden by default, swipe right or tap ≡ to reveal as an overlay

---

## Phase 1 — Static Shell

**Goal:** Server running, sidebar renders, no real terminals yet.

### 1.1 Project scaffold
- [x] `hub/` directory (flat layout, not `packages/arbor-hub/`)
- [x] `hub/package.json` — name: `arbor-hub`, deps: hono, concurrently
- [x] `hub/frontend/package.json` — svelte, vite, tailwindcss
- [x] `hub/src/server/index.ts` — hono app entry, run with `bun run`
- [x] `hub/frontend/src/App.svelte` — root component
- [x] `hub/frontend/vite.config.ts` — proxies `/api` and `/term` to Hono during development
- [x] Tailwind CSS v4 configured via `@tailwindcss/vite` plugin
- [x] Hono serves Vite-built frontend from `frontend/dist/` in production
- [x] Tokyo Night dark theme configured via CSS custom properties
- [x] Rosé Pine Dawn light theme configured, follows `prefers-color-scheme` with manual toggle override

### 1.2 Sidebar layout (static, hardcoded sessions)
- [x] Left sidebar, fixed width (220px expanded, 48px collapsed)
- [x] Toggle button (≡) at top of sidebar
- [x] Session list — hardcoded 3 fake entries for layout work
- [x] Each entry: status dot (green/grey), session name, close button (×)
- [x] Active session highlighted
- [x] New session button at bottom
- [x] Main area: placeholder where terminal will go
- [x] Theme toggle button (☀/☾) in sidebar header

### 1.3 Sidebar interaction (JS, still no backend)
- [x] Toggle sidebar expand/collapse
- [x] Collapsed: show dots + icons only, hide names
- [x] Click session → highlight as active
- [x] Keyboard: Escape collapses sidebar
- [x] Persists collapsed state in memory (not localStorage)

### 1.4 Mobile layout
- [x] Sidebar hidden by default on screens < 768px
- [x] Tap ≡ → sidebar slides in as overlay
- [x] Tap outside sidebar → closes it
- [x] Terminal area fills full width on mobile

**Milestone:** Static page with working collapsible sidebar, no backend calls.

---

## Phase 2 — Session Management (No Terminal Yet)

**Goal:** Real persistent sessions, create/rename/kill via web UI.

### 2.1 Backend: session list
- [x] `src/server/sessions.ts` — manages dtach sessions (socket files in `~/.arbor/sessions/`)
- [x] Each session is a dtach socket + JSON metadata file (created timestamp, PID)
- [x] List sessions by scanning socket directory
- [x] Handle empty state (returns `[]`)
- [x] `GET /api/sessions` → `[{ name, created, status }]`

### 2.2 Frontend: real session list
- [x] Replace hardcoded sessions with `fetch('/api/sessions')` on load
- [x] Poll every 2 seconds — new sessions appear, killed sessions disappear
- [x] Empty state: "No sessions. Create one with + New."

### 2.3 New session
- [x] `+` button at bottom of sidebar opens name input
- [x] Input appears inline in sidebar (not a modal)
- [x] Validation: lowercase, hyphens, numbers, spaces, max 40 chars
- [x] On enter: `POST /api/sessions { name }`
- [x] Backend: `dtach -N <socket> -Ez <shell>` (detached, starts user's $SHELL with TERM=xterm-256color)
- [x] Error handling: name already taken → show inline error
- [x] On success: session appears in list, is selected

### 2.4 Rename session
- [x] Double-click session name → inline edit
- [x] `PATCH /api/sessions/:name { name: newName }`
- [x] Backend renames socket + metadata files

### 2.5 Kill session
- [x] × button on each sidebar entry (visible on hover/focus, always visible on mobile)
- [x] Click × → inline confirmation: "Kill session? [Kill] [Cancel]"
- [x] On confirm: `DELETE /api/sessions/:name`
- [x] Backend: kills dtach process (tracked PID), removes socket + metadata
- [x] Session disappears from list, next session selected (or empty state)

**Milestone:** Full session CRUD via web UI. dtach sessions created/renamed/killed correctly. No terminal rendering yet.

---

## Phase 3 — Terminal Rendering

**Goal:** Click a session, see a real terminal.

### 3.1 ttyd integration
- [x] ttyd available via flox environment (v1.7.7)
- [x] `src/server/ttyd.ts` — manages ttyd process per session
- [x] Spawn: `ttyd --port <ephemeral> --writable --once dtach -a <socket> -Ez`
- [x] Track running ttyd processes in a Map keyed by session name
- [x] Assign ephemeral ports from `ARBOR_TTYD_PORT_START` (default 7900)
- [x] Kill ttyd when client disconnects or session is killed

### 3.2 WebSocket proxy
- [x] `/term/:name` — upgrades to WebSocket via Bun.serve native WebSocket
- [x] Backend proxies WebSocket to ttyd's port for that session
- [x] Proxy uses `["tty"]` subprotocol and sends `{AuthToken, columns, rows}` init handshake
- [x] On client disconnect: kill ttyd process, free port
- [x] Retry token fetch from ttyd (up to 15 attempts) to handle startup delay

### 3.3 xterm.js frontend
- [x] @xterm/xterm and @xterm/addon-fit installed as npm deps (not CDN)
- [x] Terminal.svelte component with xterm.js integration
- [x] On session select: create xterm Terminal instance in main area
- [x] Open WebSocket to `/term/:name`
- [x] ttyd text-frame protocol: `'0' + data` for input, `'1' + JSON` for resize
- [x] ttyd binary-frame output: byte 0x30 = terminal output → xterm write
- [x] Tokyo Night dark + Rosé Pine Dawn light xterm themes, synced with UI theme

### 3.4 Terminal resize
- [x] On window resize: fit addon recalculates dimensions
- [x] Send resize via ttyd text-frame protocol: `'1' + JSON {columns, rows}`
- [x] Initial dimensions sent in init handshake on WebSocket open

### 3.5 Switching sessions
- [x] Each session gets its own Terminal.svelte instance
- [x] Switching hides current terminal div, shows target
- [x] Persistent instances — not disposed on switch
- [x] Lazy init: only create xterm instance when session is first selected

**Milestone:** Click a session, get a real working terminal. Type commands, see output. Switch between sessions.

---

## Phase 4 — Live Status

**Goal:** Status dots reflect real terminal activity.

### 4.1 Backend: pty activity tracking
- [x] `src/server/activity.ts` — tracks last-byte timestamp per session
- [x] For each session with an open ttyd connection: tap the byte stream
- [x] Record `lastActive[sessionName] = Date.now()` on each chunk
- [x] `isRunning(name): boolean` — true if lastActive within ACTIVITY_WINDOW_MS

### 4.2 Status in API response
- [x] `GET /api/sessions` now returns `{ name, created, lastAttached, status: 'running' | 'idle' }`
- [x] Status computed from activity tracker at request time

### 4.3 Frontend: live status dots
- [x] Poll `/api/sessions` every 2 seconds (already polling for session list)
- [x] Update dot colour per session: green = running, grey = idle
- [x] Dot transitions smoothly (CSS transition on colour)
- [x] Collapsed sidebar: dots only, still update

**Milestone:** Status dots go green when a command is running, grey when idle. Works for all sessions including ones not currently viewed.

---

## Phase 5 — Polish

**Goal:** Feels good on desktop and mobile.

### 5.1 Desktop polish
- [ ] Sidebar resize handle — drag to adjust sidebar width
- [ ] Session name truncation with ellipsis in sidebar
- [ ] Keyboard shortcut: Ctrl+1..9 to switch sessions
- [ ] Keyboard shortcut: Ctrl+Shift+N for new session
- [ ] Title bar shows current session name

### 5.2 Mobile polish
- [ ] Floating action button (+) for new session when sidebar is hidden
- [ ] Swipe right gesture to open sidebar
- [ ] Status dot visible in collapsed/overlay sidebar
- [ ] Terminal font size appropriate for mobile (slightly larger)
- [ ] Prevent double-tap zoom on sidebar buttons

### 5.3 Error states
- [ ] dtach not installed → clear error page with install instructions
- [ ] ttyd not installed → clear error with install instructions
- [ ] Session killed externally while viewing → terminal shows disconnect message, tab greyed out
- [ ] Backend unreachable → frontend shows reconnecting indicator

### 5.4 Favicon and basic branding
- [ ] Simple favicon (tree/arbor icon or just a green dot)
- [ ] Page title: "Arbor"
- [ ] No other branding needed at this stage

**Milestone:** Usable daily on desktop and mobile. Handles error cases gracefully.

---

## Technical Decisions

### Frontend: Svelte + Vite + Tailwind
Svelte compiles away at build time — no runtime framework overhead in the browser. Reactivity fits the use case well: status dots updating, session list polling, sidebar toggling, WebSocket state. Components map naturally to UI elements (Sidebar, SessionItem, StatusDot, Terminal).

Vite for dev server and build. Fast HMR during development, clean production output.

Tailwind for styling. The sidebar states, status colours, responsive mobile layout, and dark/light mode all benefit from utility classes. Dark mode via `prefers-color-scheme` media strategy with a manual override toggle in the sidebar header.

### Themes
**Dark (default): Tokyo Night**
- Terminal background: `#1a1b26`
- Foreground: `#a9b1d6`
- UI background matches terminal — sidebar and terminal feel like one surface

**Light: Rosé Pine Dawn**
- Terminal background: `#faf4ed`
- Foreground: `#575279`
- Warm, easy on the eyes, not stark white

Both themes are applied consistently across the Tailwind UI and xterm.js theme config. Theme is stored in arbor-kit profile (`arbor profile set theme tokyo-night`) and served to the frontend on load. Switching theme updates both layers simultaneously.

### Backend: Hono + Bun.serve
Hono handles REST routes. Bun.serve provides native WebSocket support for the terminal proxy. No ORM, no templating, no dependency injection — just routes and a WebSocket handler.

### Runtime: Bun
Bun replaces Node as the runtime. Bun runs TypeScript natively — no `tsc` compile step for the server. Faster startup, built-in test runner, compatible with Node APIs used here (node-pty, ws). Install with `curl -fsSL https://bun.sh/install | bash`.

### Package manager: bun
Bun manages dependencies. The `hub/` directory has its own `package.json` for server deps, and `hub/frontend/` has a separate one for Svelte/Vite/xterm deps.

### No bundler for backend
Bun runs TypeScript directly. Vite handles the frontend bundle only.

### Polling not WebSocket for session list
Session list changes are infrequent. Polling every 2 seconds is perfectly adequate and simpler than maintaining a separate status WebSocket. The terminal itself uses WebSocket (via ttyd) for actual I/O.

### ttyd per tab not per session
Ttyd is only spawned when the user opens a tab (`ttyd --once dtach -a <socket>`). Background sessions are just idle dtach processes. This keeps resource usage proportional to what the user is actually looking at.

### Session persistence: dtach (not tmux)
Sessions are managed by dtach — a minimal detach/reattach tool. Each session is a Unix socket file in `~/.arbor/sessions/` with a JSON metadata sidecar. dtach provides exactly one feature: persistent shell sessions that survive browser disconnects. No window management, no mouse mode, no key binding conflicts. tmux was originally used but removed because its terminal multiplexer features (mouse capture, status bar, copy mode, keybindings) interfered with the web terminal experience.

### No database
Session state comes from dtach socket files + JSON metadata. Activity state lives in memory in the backend process. Nothing needs to persist across backend restarts — dtach sessions survive, activity state resets (sessions start as idle until output is seen).

---

## File Structure

```
hub/
  src/
    server/
      index.ts          ← Hono app + Bun.serve with native WebSocket
      sessions.ts       ← dtach session manager (socket files + metadata)
      ttyd.ts           ← ttyd process manager (one per active tab)
      proxy.ts          ← WebSocket proxy to ttyd (tty subprotocol)
  frontend/
    src/
      App.svelte
      app.css            ← Tailwind + theme CSS custom properties
      main.ts
      components/
        Sidebar.svelte
        SessionItem.svelte
        StatusDot.svelte
        Terminal.svelte
        NewSessionInput.svelte
      stores/
        sessions.svelte.ts  ← polling store (Svelte 5 runes)
    index.html
    vite.config.ts
    svelte.config.js
  package.json
  tsconfig.json
  PLAN.md
```

---

## Prerequisites

The following must be installed on the server before running arbor-hub:

- **Bun** — `curl -fsSL https://bun.sh/install | bash`
- **dtach** — `apt install dtach` / `brew install dtach` / `flox install dtach`
- **ttyd** — `apt install ttyd` / `brew install ttyd` / `flox install ttyd`

All are available via the project's flox environment (`flox activate`).

## Dev vs Production

**Development:**
```
bun run dev:server   → Hono on port 3000
bun run dev:frontend → Vite dev server on port 5173
```
Vite's `vite.config.ts` proxies `/api/*` and `/term/*` to Hono on port 3000. Frontend HMR works normally. Both processes run concurrently via a single `bun run dev` command using `concurrently`.

**Production:**
```
bun run build        → Vite builds frontend to dist/frontend/
bun run start        → Hono on port 3000, serves dist/frontend/ as static files
```
Single process, single port.

- **Auth** — deferred. Will need basic auth before any non-LAN exposure.
- **Arbor-post integration** — deferred. When added, Phase 6 would be: poll arbor-post for attention status, add third amber state to dots.
- **Session templates in UI** — currently the user types template commands manually in the shell. A future "start with template" option in the new session flow could present a dropdown of available templates.

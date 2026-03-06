# arbor-hub

Web terminal UI for Arbor. Provides named, persistent terminal tabs in the browser backed by tmux and ttyd. LLM-agnostic — any process can run inside a session.

---

## What It Does

- Displays all active tmux sessions as named tabs in the browser
- Each tab embeds a full interactive terminal (via ttyd) attached to that tmux session
- Sessions persist when the browser is closed — the tmux session keeps running on the server
- Status badge per tab: **running** or **idle**, detected automatically from terminal activity
- New sessions can be created from the web UI — user provides a name, a plain shell opens
- Works on mobile browsers without a native app
- Works on a plain LAN with no domain or HTTPS required

---

## What It Is Not

- Not an agent UI — it does not know about Claude Code, OpenCode, or any other agent
- Not a file manager, git UI, or code editor
- Not responsible for what runs inside sessions — it just provides the terminal window

---

## Architecture

```
browser
  └── arbor-hub frontend (vanilla JS + xterm.js)
        ├── polls GET /sessions  → tab list + running/idle status
        ├── POST /sessions       → create new named session
        └── per tab: WebSocket  → ttyd instance → tmux attach -t <name>

arbor-hub backend (Node/TypeScript, Express)
  ├── GET  /sessions          → tmux ls + per-session activity state
  ├── POST /sessions          → tmux new-session -s <name>
  ├── DEL  /sessions/:name    → tmux kill-session -t <name>
  └── /term/:name             → proxies WebSocket to per-session ttyd

activity tracker (in-process)
  └── watches pty byte flow per session
      → marks session "running" if bytes seen in last N seconds
      → marks session "idle" otherwise

tmux (system)
  └── named sessions, persistent, accessible via SSH independently

ttyd (system)
  └── one instance per active tab, spawned on demand
      runs: tmux attach -t <name>
      killed when tab is closed
```

No external services required. No arbor-post dependency at this stage. Status is derived entirely from pty activity within the arbor-hub process.

---

## Session Lifecycle

### Discovery
Arbor-hub reads existing sessions from tmux on startup and on each poll:

```bash
tmux ls -F "#{session_name}|#{session_created}|#{session_last_attached}"
```

Any tmux session on the server appears as a tab automatically — whether created via the web UI, a session template, or plain `tmux new-session` over SSH. Sessions killed outside arbor-hub disappear on next poll.

### Creating a Session
The web UI provides a simple "New Session" button. Clicking it opens a small input asking for a session name. On submit:

1. Backend runs `tmux new-session -s <name> -d` (detached, starts a plain shell)
2. New tab appears in the UI
3. User clicks the tab, ttyd spawns and attaches to it
4. User is at a plain bash/zsh prompt — from here they can run anything: a session template, an agent, plain commands

Session name rules (enforced in UI and backend):
- Lowercase letters, numbers, hyphens only
- No spaces
- Max 40 characters
- Must be unique (tmux enforces this)

### Closing a Session
Close button on the tab. Confirmation dialog ("This will kill the tmux session and everything running in it"). On confirm, backend kills the tmux session. Tab disappears.

Closing the browser tab does not close the session. The tmux session keeps running. Reopening arbor-hub shows it again.

---

## Status Badges

Two states only at this stage:

| State | Colour | Meaning |
|---|---|---|
| Running | Green | pty output activity in last 3 seconds |
| Idle | Grey | no recent output |

### How Running Is Detected

The arbor-hub backend spawns and manages ttyd processes per session. The pty output stream that ttyd reads from (the tmux session's output) passes through the backend on its way to the browser WebSocket. The activity tracker taps into this stream:

```
tmux session output
  → pty read in backend
  → [activity tracker: record timestamp per session]
  → WebSocket
  → browser xterm.js
```

When a tab is not open (no active WebSocket connection), the backend still maintains a lightweight pty reader for the session solely to track activity. This keeps status accurate even for sessions the user isn't currently viewing.

Poll interval for status in the frontend: every 2 seconds. Simple GET /sessions returning current state. No WebSocket needed for status — polling is sufficient at this scale.

### What Counts as Activity

Any bytes written to the terminal output. This includes:
- An agent actively writing output
- A command running and producing output  
- A progress bar updating
- A prompt being redrawn

It does not include the user typing input — only output from the terminal process.

A session that is waiting for user input at a prompt with no output (e.g. `read -p "Enter value: "`) will appear idle even though it is technically waiting. This is acceptable — the user can see it is at a prompt if they look at the tab.

---

## Tab UI

### Layout
- Tab bar across the top (horizontal scroll on mobile)
- Each tab: session name + status dot (green/grey) + close button
- Terminal fills the viewport below the tab bar
- "New Session" button at the end of the tab bar (or floating button on mobile)

### Tab Behaviour
- Clicking a tab that has no active ttyd: spawns ttyd, connects WebSocket, terminal appears
- Clicking a tab that is already active: switches to it (no reconnect needed)
- Tabs are lazy — ttyd only runs for tabs the user has opened at least once since page load
- Background tabs (not currently viewed) have a lightweight pty reader for activity tracking but no full ttyd running

### Persistence
Tabs are derived from tmux sessions, not stored in the web app. Refreshing the page or reopening the browser shows all existing tmux sessions exactly as they were. No local storage, no session cookies needed for tab state.

### Mobile
- Tab bar scrolls horizontally
- Status dot is large enough to read at a glance
- New session button is a floating action button on small screens
- Terminal fills available viewport (virtual keyboard shrinks it on mobile — standard browser behaviour)
- Touch keyboard works via xterm.js native support

---

## New Session Flow (Detailed)

```
User clicks "New Session"
  → modal appears: text input for session name
  → user types "myapp-feature-auth", presses enter
  → POST /sessions { name: "myapp-feature-auth" }
  → backend: tmux new-session -s myapp-feature-auth -d /bin/bash
  → backend: returns { name: "myapp-feature-auth", created: true }
  → frontend: new tab appears, automatically selected
  → frontend: spawns ttyd for this session, connects WebSocket
  → user sees a plain shell prompt
```

From the plain shell, the user can:
- Run a session template: `~/.config/arbor/templates/claude-code.sh`
- Start an agent directly: `claude` or `opencode`
- Work in a plain shell

The web UI does not guide this — that is intentional. The template system is terminal-side.

---

## Backend: ttyd Management

Each tab that has been opened gets its own ttyd process:

```typescript
// spawned on first tab open
const proc = spawn('ttyd', [
  '--port', String(port),      // ephemeral port assigned per session
  '--once',                    // exit after first client disconnects
  'tmux', 'attach', '-t', name
]);

// frontend connects WebSocket to /term/<name>
// backend proxies to ttyd's port
```

Ttyd processes are tracked in a Map keyed by session name. When the tab is closed (WebSocket disconnect), the ttyd process is killed. On next tab open, a new ttyd is spawned. This keeps resource usage low — only open tabs have active ttyd processes.

---

## Dependencies

**Runtime:** Bun (runs TypeScript natively, no compile step for server)
**Package manager:** pnpm workspaces
**Package name:** `arbor-hub`

| Dependency | Purpose |
|---|---|
| hono | HTTP server and routing |
| ws | WebSocket server and proxy |
| node-pty | pty reading for activity tracking |
| svelte + vite | Frontend framework and build |
| tailwindcss | Styling and dark/light mode |
| xterm + xterm-addon-fit | Terminal emulator in browser |

No database. No arbor-post dependency. No auth (deferred).

---

## Configuration

```env
ARBOR_HUB_PORT=3000
ARBOR_ACTIVITY_WINDOW_MS=3000    # bytes within this window = "running"
ARBOR_STATUS_POLL_MS=2000        # how often frontend polls /sessions
ARBOR_TTYD_PORT_START=7900       # ephemeral port range start for ttyd instances
```

---

## What Is Explicitly Out of Scope (This Stage)

- Attention / error status (deferred — requires arbor-post)
- Arbor-post integration (deferred)
- Push notifications (deferred)
- Auth (deferred)
- File explorer, git UI, code search
- Agent-specific features
- Multi-user

---

## Development Order

1. **Session list** — GET /sessions from `tmux ls`, static frontend showing tab names
2. **New session** — POST /sessions, name input modal, tab appears
3. **Kill session** — DEL /sessions/:name, close button with confirmation
4. **ttyd integration** — spawn ttyd per tab, proxy WebSocket, terminal renders
5. **Activity tracking** — node-pty reader per session, running/idle detection
6. **Status polling** — frontend polls /sessions every 2s, updates status dots
7. **Mobile polish** — touch, scroll, floating button, viewport handling

Steps 1-3 give a working session manager with no terminal yet. Step 4 adds the terminal. Steps 5-6 add live status. Step 7 is polish. Each step is independently testable and useful.

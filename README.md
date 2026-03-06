# Arbor

A self-hosted developer workspace manager. Persistent web-accessible terminal sessions, project-aware tooling, LLM agent integration, and lightweight infrastructure orchestration — without requiring any specific LLM, cloud service, or domain name.

Works on a plain LAN. No domain, no HTTPS required. Accessible from mobile. LLM-agnostic — Claude Code, OpenCode, Aider, a plain shell, or no agent at all.

---

## Packages

| Package | Description | Status |
|---|---|---|
| [`hub`](./hub/) | Web terminal UI — named persistent sessions, live status | Active |
| [`post`](./post/) | Event and status message server | Planned |
| [`kit`](./kit/) | CLI — deploy, ports, memory, messaging | Planned |
| [`kit-mcp`](./kit-mcp/) | MCP server — approval/permission tool for LLM agents | Planned |
| [`memory`](./memory/) | Knowledge layer — semantic memory, queryable docs | Planned |

---

## Getting Started

### Prerequisites

Install on the server that will run Arbor:

```bash
# Bun (runtime)
curl -fsSL https://bun.sh/install | bash

# pnpm (package manager)
bun install -g pnpm

# tmux (session persistence)
apt install tmux        # debian/ubuntu
brew install tmux       # macOS

# ttyd (browser terminal bridge)
apt install ttyd        # debian/ubuntu
brew install ttyd       # macOS
# or download binary: github.com/tsl0922/ttyd/releases
```

### Install

```bash
git clone https://github.com/yourname/arbor.git
cd arbor
pnpm install
```

### Run arbor-hub

```bash
# Development
pnpm --filter arbor-hub dev

# Production
pnpm --filter arbor-hub build
pnpm --filter arbor-hub start
```

Open `http://<server-ip>:3000` from any browser on your network.

---

## How It Works

Arbor is a collection of loosely coupled tools. Each package is independently useful. See [ARCHITECTURE.md](./ARCHITECTURE.md) for how they connect.

The short version:

- **arbor-hub** gives you a web UI with named terminal tabs backed by tmux. Sessions persist when you close the browser.
- **arbor-kit** gives you CLI commands for deploying feature branches, managing ports, and querying a knowledge base. LLM agents call these as shell commands.
- **arbor-post** is the message bus between terminal sessions and the web UI — used for status signals and approval requests.
- **arbor-kit-mcp** is the only LLM-specific component — it hooks into Claude Code's permission system so approval prompts surface in the terminal.
- **arbor-memory** stores facts and documents about your projects, queryable by semantic similarity.

---

## Design Principles

- **LLM-agnostic** — any agent or no agent. The web UI does not know or care what runs in a terminal.
- **Works without the web UI** — every session is a real tmux session. SSH in, attach directly.
- **LAN-first** — runs on your local network with no external dependencies.
- **No secrets stored** — Arbor stores pointers to where credentials live, never the credentials themselves.
- **Additive** — components are optional. arbor-hub works without arbor-post. arbor-kit works without arbor-memory.

---

## Documentation

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — component design and data flows
- [docs/DECISIONS.md](./docs/DECISIONS.md) — what was considered, what was excluded and why, open questions
- [hub/README.md](./hub/README.md)
- [hub/PLAN.md](./hub/PLAN.md)

---

## Monorepo Structure

```
arbor/
  hub/                  ← web terminal UI
  post/                 ← event server
  kit/                  ← CLI
  kit-mcp/              ← MCP server
  memory/               ← knowledge layer
  docs/
    ARCHITECTURE.md
    DECISIONS.md
  package.json          ← pnpm workspace root
  pnpm-workspace.yaml
  README.md
```

---

## Stack

- **Runtime:** Bun
- **Package manager:** pnpm workspaces
- **Backend:** Hono
- **Frontend:** Svelte + Vite + Tailwind
- **Terminal:** xterm.js + ttyd + tmux
- **Storage:** SQLite + sqlite-vec
- **Embeddings:** fastembed (in-process)
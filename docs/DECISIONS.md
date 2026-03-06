# Arbor — Design Decisions

What was considered, what was chosen, what was excluded and why, and what remains open.

---

## Core Constraints

These shaped every decision:

- Run on a modest local server, accessible on a plain LAN with no domain or HTTPS
- Work entirely without a web UI — the web UI is an enhancement, not a requirement
- LLM-agnostic — no assumption about which agent runs inside a session
- Use Claude Code's subscription model, not the Anthropic API — no per-token billing
- Components should be independently useful, not tightly coupled

---

## What Was Excluded

### Cloud / hosted services

**Claude.ai Web / claude.ai/code**
Anthropic's hosted Claude Code interface. Excluded because it requires Anthropic's cloud infrastructure, cannot be self-hosted, and ties the system to Anthropic's platform.

**Anthropic API**
Using the API directly would enable more flexibility but costs money per token and requires API keys. Arbor is designed around the Claude Code Max subscription — the `claude` CLI is authenticated via subscription. All Claude interactions go through the CLI, not the API.

**Cloud embedding APIs (OpenAI, Anthropic)**
Excluded because they require API keys, cost money, and send data off the LAN. Arbor is designed to work fully offline after initial setup.

---

### Frontend tools

**Vanilla JS**
Initially considered for simplicity. Excluded once the UI complexity was clear — dynamic session lists, WebSocket state, status polling, sidebar toggling, and theme switching across both the UI and terminal all benefit from a component model. Vanilla JS would become messy fast.

**React**
Considered. Good AI coding support, huge ecosystem. Passed over in favour of Svelte because Svelte compiles away at build time with no runtime overhead and its reactivity model fits the use case (status updates, polling) naturally. React remains a valid fallback if Svelte causes friction.

**Vue, Lit, Preact**
Considered briefly. No strong reason to pick any over Svelte for this use case.

---

### Backend frameworks

**Express**
The obvious Node choice. Passed over for Hono because Hono is TypeScript-first, lighter, and handles WebSocket upgrades more cleanly. Express is used as the reference mental model — the structure is similar.

**NestJS**
The Django equivalent for Node — full batteries, dependency injection, ORM. Too heavy for what arbor-hub's backend needs to do: a handful of routes, process management, WebSocket proxying.

**Django itself**
Familiar to the author but wrong language and wrong paradigm for this use case. Django is designed for database-backed web apps with templating and form handling. Arbor-hub's backend is primarily process management and WebSocket proxying.

---

### Runtime and tooling

**Node.js**
Replaced by Bun. Bun runs TypeScript natively (no compile step for the server), starts faster, and is compatible with the Node APIs used here. pnpm workspaces manages the monorepo.

**npm / yarn**
pnpm chosen for workspaces. Faster installs, strict dependency isolation, good monorepo support.

**Turborepo / Nx**
Monorepo build orchestration tools. Excluded — overkill at this stage. pnpm workspaces is sufficient. Can be added later if build times become a problem.

---

### Infrastructure

**Tailscale**
Initially considered as the network layer for remote access. Excluded as a requirement — it adds an external dependency and requires account setup. Arbor works on a plain LAN. Users who want Tailscale can layer it on top independently.

**Wildcard DNS / subdomain routing**
Considered for giving each Docker Compose stack its own subdomain (e.g. `feature-auth.server.local`). Excluded because mDNS (`.local`) does not support wildcard subdomains, and configuring dnsmasq requires router-level DNS changes. Port-based routing is used instead. Coolify's Traefik handles per-stack network isolation so ports don't conflict at the container level.

**AgentOS (saadnvd1)**
Mobile-first web UI for AI coding sessions. Evaluated as a base for arbor-hub. Excluded because it is agent-opinionated — session creation hardcodes known agent CLIs (Claude Code, Codex, OpenCode). Forking it to be fully generic would require significant changes. Arbor-hub is built from scratch with no agent assumptions. AgentOS validated the tmux-backed approach.

**CloudCLI / claude-code-webui / other Claude-specific UIs**
All excluded for the same reason — they assume Claude Code is the process running in the terminal and build around that assumption.

**LibreChat**
Full-featured self-hosted chat UI. Excluded — it is a chat interface, not a terminal manager. Requires multiple services (MongoDB, PostgreSQL, MeiliSearch). Wrong abstraction entirely.

---

### Vector / memory infrastructure

**LanceDB**
Vector database purpose-built for embeddings. Excluded in favour of sqlite-vec. Arbor already uses SQLite for all other storage. sqlite-vec runs in-process with no additional server. The data volumes involved (one user, hundreds to low thousands of memory entries) are far below the scale where LanceDB's advantages matter.

**Ollama for embeddings**
Considered as the embedding model runtime. Excluded because it adds a separate long-running server process. fastembed runs embedding models in-process as a library — no server required. Users already running Ollama can still use it by pointing arbor-memory at an Ollama-compatible endpoint.

---

### Features explicitly out of scope

**Cron / scheduled tasks**
OpenClaw-style scheduled autonomous tasks. Arbor is a developer workspace tool, not a personal assistant.

**Messaging channel integration (Telegram, Slack, WhatsApp)**
OpenClaw connects to messaging apps as interaction channels. Out of scope — Arbor is accessed via the web UI or terminal directly.

**Native mobile apps**
Arbor-hub's web UI is responsive and mobile-friendly. A native app adds no meaningful capability for this use case.

**Skills / plugin marketplace**
OpenClaw-style community skills registry. Arbor uses session templates (shell scripts) for workflow customisation. Simpler, composable, no registry infrastructure needed.

**Multi-model orchestration via the web app**
Keeping the web app LLM-agnostic means orchestration stays inside the terminal session. Claude acts as controller and delegates to subagents or browser agents via MCP or shell commands — the web app never sees this.

**MCP for all CLI operations**
Initially considered making everything an MCP tool. Excluded because LLM agents can run shell commands — `arbor deploy feature-auth` is just as callable as an MCP tool call, and requires no MCP server infrastructure. MCP is reserved for the approval flow, which genuinely requires intercepting Claude Code's execution.

---

## What Was Deferred (Not Excluded)

**Auth**
Deferred while Arbor is LAN-only and single-user. Will need basic auth before any public exposure. Basic auth via a reverse proxy (Caddy, nginx) is the likely path — no need to bake it into each component.

**Attention / error status in arbor-hub**
The amber "attention" state (e.g. agent waiting for approval) requires arbor-post to be running. Deferred to a later stage. Running and idle status is implemented first using only pty activity detection inside arbor-hub.

**WebSocket-based approval UI**
Approval prompts currently surface in the terminal (blocking stdin). Future enhancement: surface in arbor-hub as a modal, with Web Push notification if the user hasn't responded after a timeout. Architecture supports this — arbor-post is already the message bus.

**Push notifications**
Web Push API for browser notifications when attention is needed. Deferred until arbor-post and attention status are implemented.

**Post-session memory extraction**
Automatically extracting learnings from session transcripts after a session ends. Currently agents must call `arbor memory store` explicitly. Deferred — validate what kinds of memories are useful before building automatic extraction.

**Multi-user**
Not designed for, not prevented. SQLite profile is currently single-user. Multi-user would require session ownership, per-user profiles, and auth. Future consideration.

**Browser agent hosting**
Browserless for headless browser automation (booking, form filling, credential entry). Can run on the same server or a separate machine. Deferred until browser agent use cases are active.

---

## Security Notes

Arbor is explicitly a LAN-internal tool. These principles apply regardless:

- Arbor never stores secrets. Only pointers to where secrets live (file paths, env var names).
- The web UI and arbor-post should not be exposed to the public internet without auth.
- Exec approval exists so the user retains control over destructive or sensitive actions taken by agents.
- The OpenClaw January 2026 vulnerability is a cautionary example: 42,665 publicly exposed instances, 93% with auth bypass, all from trusting user-supplied URLs without validation. Any URL handling in arbor-hub must validate input.

---

## Open Questions

- **ttyd vs custom pty server** — ttyd is a system dependency. A custom node-pty based WebSocket server would remove the dependency but adds implementation complexity. Revisit if ttyd causes install friction.
- **Svelte vs React** — Svelte is the choice but Claude Code and other coding agents are more familiar with React. If AI-assisted development of arbor-hub's frontend becomes painful, migrate to React + Vite (same Tailwind, same structure).
- **Per-project Coolify resource creation via API** — currently users set up Coolify resources manually. Coolify's API may support dynamic resource creation. Worth investigating when the deploy workflow is built out.
- **arbor-memory as separate package vs part of arbor-kit** — currently planned as a separate package imported as a library by arbor-kit. If it never gets used independently, collapsing it into arbor-kit/core simplifies the structure.
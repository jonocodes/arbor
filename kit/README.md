# arbor-kit

The Arbor CLI. All infrastructure actions available as shell commands. Used by humans typing in the terminal and by LLM agents running shell commands — identically.

---

## Design Principles

- Every command is a thin wrapper around a core function in `/core`
- Output is human-readable by default, JSON with `--json` flag
- Commands are silent on success unless there is something to print
- Fails loudly with a non-zero exit code on error
- Works without arbor-post running (degrades gracefully)
- Works without Coolify configured (deploy commands fail with a clear message)
- No LLM-specific logic — agents are just another caller

---

## Commands

### Port Management

```bash
arbor port assign <project>
# Returns the assigned port for this project (assigns one if not already assigned)
# Prints: 3101

arbor port release <project>
# Frees the port back to the registry

arbor port list
# Shows all current port assignments
# project          port
# myapp            3101
# other-project    3201
```

Port assignments are stored in SQLite. The registry starts at a configurable base port and increments by 100 per project (leaving room for multiple services per stack). Projects always get the same port once assigned.

### Deployment

```bash
arbor deploy <project> [--branch <branch>]
# Triggers a Coolify deployment for the named project
# Uses current git branch if --branch not specified
# Prints the deployment URL or ID on success

arbor deploy status <project>
# Checks current deployment status from Coolify

arbor deploy list
# Lists all known projects and their last deployment status
```

Coolify connection is configured once in arbor-kit config. Deploy commands call the Coolify REST API. The Coolify resource UUID per project is stored in SQLite (set up once by the user).

### Messaging

```bash
arbor msg <session> <event> [message]
# Posts an event to arbor-post
# arbor msg myapp-feature-auth attention
# arbor msg myapp-feature-auth idle
# arbor msg myapp-feature-auth info "deployed successfully"

arbor msg $ARBOR_SESSION_ID attention
# Uses env var — standard in session templates
```

If `ARBOR_SERVER` is not set, posts to `http://localhost:7842` by default. If arbor-post is unreachable, exits 0 with a warning.

### Memory

```bash
arbor memory search "<query>"
# Semantic search across all memory scopes
# arbor memory search "how does this project handle auth"
# Returns: ranked list of relevant chunks with source

arbor memory search "<query>" --scope project:<name>
# Scoped to a specific project

arbor memory store "<fact>"
# Stores a fact in global memory
# arbor memory store "user prefers pnpm over npm"

arbor memory store "<fact>" --scope project:<name>
# Stores a fact scoped to a project

arbor memory add-doc <path>
# Chunks and embeds a markdown file, adds to searchable knowledge base
# arbor memory add-doc ./docs/architecture.md

arbor memory list [--scope global|project:<name>]
# Lists stored facts and documents
```

### Profile

```bash
arbor profile get <key>
# arbor profile get workspace
# Returns: /home/user/projects

arbor profile set <key> <value>
# arbor profile set workspace /home/user/projects
# arbor profile set coolify_url http://192.168.1.50:8000

arbor profile list
# Lists all profile keys (not values, for privacy)

arbor profile dump [--format=markdown]
# Dumps profile as markdown for injection into CLAUDE.md
```

Profile is stored in SQLite. Values are plain text. Keys that reference secrets store only a pointer (e.g. `anthropic_key_location: ~/.config/keys/anthropic`) — never the secret itself.

### Session

```bash
arbor session register <name> [--template <template>]
# Registers a session with arbor-post so it appears with metadata
# Called automatically by session templates

arbor session list
# Lists sessions arbor knows about (supplements tmux ls)
```

---

## Configuration

`~/.config/arbor/config.json`:

```json
{
  "post_url": "http://localhost:7842",
  "coolify_url": "http://192.168.1.50:8000",
  "coolify_token": "<token>",
  "port_base": 3100,
  "port_step": 100,
  "db_path": "~/.config/arbor/arbor.db"
}
```

Set via:
```bash
arbor profile set coolify_url http://192.168.1.50:8000
arbor profile set coolify_token <token>
```

---

## Core Library

All commands are thin wrappers. The actual logic lives in `/core`:

```
/core
  ports.ts       — port registry CRUD
  coolify.ts     — Coolify API calls
  messaging.ts   — POST to arbor-post
  memory.ts      — sqlite-vec search and store
  profile.ts     — profile key/value store
  db.ts          — SQLite connection and schema
```

Arbor-kit-mcp imports from `/core` directly — no shell subprocess needed for MCP tools.

---

## Environment Variables

When set (typically by session templates), these override config:

```bash
ARBOR_SERVER=http://localhost:7842    # arbor-post URL
ARBOR_SESSION_ID=myapp-feature-auth  # current session name
ARBOR_PROJECT=myapp                  # current project name
```

When not set, arbor-kit uses config file values and degrades gracefully.

---

## Agent Usage

LLM agents call arbor-kit as shell commands. No special integration needed beyond the agent being able to run shell commands (which all major coding agents can).

Example agent workflow:
```bash
# agent is working on feature-auth branch of myapp
arbor memory search "myapp deployment setup"
# → returns: "myapp uses docker compose, coolify resource ID abc123, port 3101"

arbor deploy myapp --branch feature-auth
# → triggers Coolify deployment, prints status URL

arbor msg $ARBOR_SESSION_ID info "deployed feature-auth to port 3101"
```

The agent does not need to know how Coolify works, how ports are assigned, or where the memory facts came from. It just calls the commands.

---

## Dependencies

| Dependency | Purpose |
|---|---|
| commander | CLI argument parsing |
| better-sqlite3 | SQLite |
| sqlite-vec | Vector search extension |
| fastembed | In-process embeddings |
| node-fetch | HTTP calls to arbor-post and Coolify |

---

## Development Order

1. `db.ts` — schema, connection
2. `profile` commands — get/set/list/dump
3. `port` commands — assign/release/list
4. `msg` command — post to arbor-post
5. `deploy` commands — Coolify integration
6. `memory` commands — store/search/add-doc
7. `session` commands — register/list

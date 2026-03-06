# arbor-kit-mcp

MCP server for Arbor. Exposes approval/permission handling as an MCP tool for use with Claude Code's `--permission-prompt-tool` flag and compatible agents. The only LLM-specific component in Arbor.

---

## What It Does

- Exposes a single MCP tool: `arbor_approve`
- When Claude Code requests permission to run a command, it calls `arbor_approve` instead of prompting the terminal
- `arbor_approve` posts an attention signal to arbor-post, then blocks waiting for the user to respond
- The user types their response in the terminal — allow, deny, always, never
- The decision is returned to Claude Code which proceeds or aborts

This is the only piece of Arbor that needs to be MCP rather than CLI, because it needs to interrupt Claude Code's execution flow rather than just returning a value.

---

## Why Only One Tool

Everything else in arbor-kit (deploy, port, memory, msg) is exposed as CLI commands that agents call via shell. MCP is only used here because the approval flow requires Claude Code to pause and wait for an async human response — something a simple shell command exit code cannot express cleanly.

Future consideration: memory search could also be an MCP tool to provide typed structured responses. Currently CLI is sufficient.

---

## The Approval Tool

```typescript
// Tool name as registered in MCP
"arbor_approve"

// Input schema
{
  "tool": string,       // the tool Claude wants to use e.g. "Bash"
  "action": string,     // what it wants to do e.g. "rm -rf ./dist"
  "context": string     // why it wants to do it
}

// Output schema
{
  "decision": "allow" | "deny" | "always" | "never",
  "reason": string      // optional, for "never" decisions worth noting
}
```

---

## Flow

```
Claude Code wants to run a command
  → calls arbor_approve via MCP
    → arbor-kit-mcp posts attention to arbor-post
    → arbor-kit-mcp prints to terminal:
        ┌─────────────────────────────────────────┐
        │ APPROVAL REQUIRED                        │
        │ Tool:    Bash                            │
        │ Action:  rm -rf ./dist                  │
        │ Context: cleaning build artifacts        │
        │                                          │
        │ [a] allow  [d] deny  [A] always  [N] never │
        └─────────────────────────────────────────┘
    → blocks on stdin waiting for keypress
  → user presses a key
    → decision posted to arbor-post (resolves any pending web UI display)
    → decision returned to Claude Code via MCP response
Claude Code proceeds or aborts based on decision
```

---

## Always / Never Decisions

When the user selects **always** or **never**, the decision is stored in arbor-kit's SQLite database:

```sql
CREATE TABLE exec_permissions (
  pattern     TEXT NOT NULL,   -- glob pattern e.g. "rm -rf *"
  decision    TEXT NOT NULL,   -- "allow" or "deny"
  scope       TEXT NOT NULL,   -- "global" or "project:<n>"
  created_at  TEXT NOT NULL
);
```

On subsequent calls to `arbor_approve`, the tool checks stored permissions first. If a matching pattern exists, the decision is returned immediately without prompting. The user is never asked the same question twice for the same action.

Pattern matching uses glob syntax. Examples:
- `rm -rf *` → deny always
- `git commit *` → allow always
- `docker compose up *` → allow always, project:myapp

---

## Claude Code Setup

One-time terminal setup:

```bash
claude config set permissionPromptTool mcp__arbor__arbor_approve
```

Add to Claude Code's MCP config (`~/.claude/mcp.json`):

```json
{
  "mcpServers": {
    "arbor": {
      "command": "node",
      "args": ["~/.config/arbor/mcp/index.js"],
      "env": {
        "ARBOR_SERVER": "http://localhost:7842"
      }
    }
  }
}
```

After this, every Claude Code session on this machine routes approval requests through arbor-kit-mcp automatically. No per-session configuration needed.

---

## Compatibility

Any agent that supports `--permission-prompt-tool` or equivalent MCP-based approval hooks can use arbor-kit-mcp. Claude Code is the primary target. Other agents that support MCP tools can call `arbor_approve` directly if they implement their own permission flow.

Agents that do not support MCP still benefit from Arbor — they just use the CLI for everything and handle permissions via their own mechanisms.

---

## Graceful Degradation

If arbor-post is not running, `arbor_approve` still works — it just skips posting the attention signal. The terminal prompt still appears and blocks for user input. The approval flow is unaffected.

---

## Dependencies

| Dependency | Purpose |
|---|---|
| @modelcontextprotocol/sdk | MCP server implementation |
| better-sqlite3 | Permission pattern storage |
| readline | Blocking stdin for terminal input |

Imports `/core` from arbor-kit directly — no subprocess or HTTP call to arbor-kit needed.

---

## Future

- Respond from arbor-hub: surface pending approvals in the web UI so the user can approve from their phone without looking at the terminal
- Push notifications: if approval has been pending longer than N seconds and no terminal response, send a Web Push notification to registered browsers
- Per-project permission profiles: different always/never rules for different projects

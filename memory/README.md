# arbor-memory

Knowledge layer for Arbor. Stores facts, session learnings, and reference documents. Queryable by semantic similarity. Used by humans via arbor-kit CLI and by LLM agents via shell commands.

---

## What It Does

- Stores short facts: "user prefers pnpm", "myapp runs on port 3101"
- Stores reference documents: architecture docs, runbooks, READMEs
- Retrieves relevant chunks by semantic similarity to a query
- Scopes memory globally or per-project
- Runs entirely in-process — no embedding server, no vector database server

---

## Storage

All memory lives in the main Arbor SQLite file alongside profile and port data. The sqlite-vec extension adds vector search capability in-process.

```sql
CREATE TABLE memories (
  id          TEXT PRIMARY KEY,
  content     TEXT NOT NULL,
  scope       TEXT NOT NULL,    -- "global" or "project:<name>"
  source      TEXT,             -- "user", "agent", "doc:<filename>"
  created_at  TEXT NOT NULL
);

CREATE TABLE memory_vectors (
  id          TEXT PRIMARY KEY,  -- matches memories.id
  embedding   BLOB NOT NULL      -- float32 vector from fastembed
);
-- sqlite-vec virtual table for ANN search over memory_vectors
```

---

## Embeddings

Generated in-process via **fastembed** using the `nomic-embed-text` model (~274MB, downloaded once on first use). No Ollama, no API calls, no separate server. The embedding model runs as a library call inside the arbor-kit process.

This means:
- Works fully offline after first run
- No API keys needed
- No cost per embedding
- Slightly slower than a dedicated embedding server — acceptable for this use case

---

## Scopes

**Global** — facts about the user, environment, cross-project preferences. Always searched unless explicitly scoped.

```bash
arbor memory store "user prefers pnpm over npm"
arbor memory store "server LAN IP is 192.168.1.50"
arbor memory store "coolify runs on port 8000"
```

**Per-project** — facts specific to a project. Searched in addition to global when a project scope is specified.

```bash
arbor memory store "auth uses JWT, tokens expire in 24h" --scope project:myapp
arbor memory store "docker compose has 4 services: api, web, db, redis" --scope project:myapp
arbor memory add-doc ./docs/architecture.md --scope project:myapp
```

---

## Search

Returns the top-N most relevant chunks ranked by cosine similarity to the query embedding.

```bash
arbor memory search "how is authentication handled"
# searches global + current project (if ARBOR_PROJECT is set)

arbor memory search "deployment setup" --scope project:myapp
# searches global + myapp

arbor memory search "preferences" --scope global
# searches global only

arbor memory search "docker" --limit 5
# returns top 5 results (default: 3)
```

Output:
```
[0.92] project:myapp | docker compose has 4 services: api, web, db, redis
[0.87] global        | coolify runs on port 8000
[0.71] project:myapp | source: architecture.md | "The API service handles..."
```

---

## Document Ingestion

Markdown files are chunked (by heading and paragraph), embedded chunk by chunk, and stored with source metadata.

```bash
arbor memory add-doc ./docs/architecture.md --scope project:myapp
arbor memory add-doc ~/notes/server-setup.md
arbor memory add-doc ./README.md
```

Chunks are stored with `source: doc:<filename>` so search results identify their origin. Re-adding the same file replaces existing chunks from that source.

---

## Agent Integration

Agents are informed about arbor-memory via a block injected into CLAUDE.md or the system prompt by the session template:

```markdown
## Knowledge Base

You have access to a persistent knowledge base about this user,
their environment, and their projects.

Before starting any task, search for relevant context:
  arbor memory search "<description of what you're about to do>"

When you learn something worth remembering, store it:
  arbor memory store "<fact>" [--scope project:<name>]

When you find a useful document, add it:
  arbor memory add-doc <path> [--scope project:<name>]
```

Any agent that can run shell commands uses the knowledge base identically. No MCP required.

---

## What Is Not Stored

- Secrets, API keys, passwords — never. Only pointers to where they live.
- Full conversation transcripts — only extracted facts and learnings
- Binary files — only text and markdown

---

## Dependencies

| Dependency | Purpose |
|---|---|
| better-sqlite3 | SQLite |
| sqlite-vec | Vector search (loadable extension) |
| fastembed | In-process embedding model |

---

## Future

- Post-session extraction: after a session ends, run a summarization pass to extract learnings automatically rather than requiring the agent to call `memory store` explicitly
- Memory decay: old low-relevance memories could be pruned or summarised over time
- Export/import: portable memory snapshots for backup or moving to a new server

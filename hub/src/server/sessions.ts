import { spawn } from "bun";
import { mkdirSync, readdirSync, renameSync, unlinkSync, existsSync, statSync, readFileSync, writeFileSync } from "fs";
import { execSync } from "child_process";
import { join } from "path";
import { readConfig } from "./config.ts";

export interface Session {
  name: string;
  created: number;
  status: "running" | "idle";
}

// Directory for dtach sockets and metadata
const SESSIONS_DIR = process.env.ARBOR_SESSIONS_DIR
  || join(process.env.HOME || "/tmp", ".arbor/sessions");

mkdirSync(SESSIONS_DIR, { recursive: true });

// Each session has:
//   <name>.sock   — dtach socket
//   <name>.json   — metadata { created, shell }

function socketPath(name: string): string {
  return join(SESSIONS_DIR, `${name}.sock`);
}

function metaPath(name: string): string {
  return join(SESSIONS_DIR, `${name}.json`);
}

function isSocketAlive(name: string): boolean {
  const sock = socketPath(name);
  if (!existsSync(sock)) return false;
  // Try to stat the socket — if the process died, we can detect stale sockets
  try {
    statSync(sock);
    return true;
  } catch {
    return false;
  }
}

function readMeta(name: string): { created: number; pid?: number } {
  try {
    const data = JSON.parse(readFileSync(metaPath(name), "utf-8"));
    return { created: data.created || 0, pid: data.pid };
  } catch {
    return { created: 0 };
  }
}

export async function listSessions(): Promise<Session[]> {
  try {
    const files = readdirSync(SESSIONS_DIR);
    const sessions: Session[] = [];

    for (const file of files) {
      if (!file.endsWith(".sock")) continue;
      const name = file.slice(0, -5); // strip .sock
      const alive = isSocketAlive(name);
      const meta = readMeta(name);
      sessions.push({
        name,
        created: meta.created,
        status: alive ? "running" : "idle",
      });
    }

    return sessions.sort((a, b) => a.created - b.created);
  } catch {
    return [];
  }
}

// Allow: lowercase, numbers, hyphens, spaces. Must start with alphanumeric.
const SESSION_NAME_RE = /^[a-z0-9][a-z0-9 -]{0,39}$/;

export function getDefaultShell(): string {
  return userShell();
}

function userShell(): string {
  // $SHELL may not reflect the user's login shell (e.g. NixOS sets it to bash).
  // Check /etc/passwd for the real login shell.
  try {
    const entry = execSync(`getent passwd ${process.env.USER || "root"}`, { encoding: "utf-8" }).trim();
    const loginShell = entry.split(":").pop();
    if (loginShell) return loginShell;
  } catch { /* fall through */ }
  return process.env.SHELL || "bash";
}

export async function createSession(name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!SESSION_NAME_RE.test(name)) {
    return { ok: false, error: "Lowercase letters, numbers, hyphens, and spaces (max 40 chars)" };
  }

  const sock = socketPath(name);
  if (existsSync(sock)) {
    return { ok: false, error: "Session already exists" };
  }

  // Read config for shell and start directory preferences
  const config = readConfig();
  const shell = config.shell || userShell();
  const cwd = config.startDir || process.env.HOME || undefined;

  const proc = spawn({
    cmd: ["dtach", "-N", sock, "-Ez", shell],
    cwd,
    stdout: "ignore",
    stderr: "ignore",
    stdin: "ignore",
    env: { ...process.env, TERM: "xterm-256color" },
  });

  // Wait for socket to appear
  for (let i = 0; i < 20; i++) {
    if (existsSync(sock)) break;
    await new Promise((r) => setTimeout(r, 50));
  }

  // Write metadata with PID
  writeFileSync(metaPath(name), JSON.stringify({ created: Date.now(), pid: proc.pid }));

  // Send init command into the shell via dtach attach
  if (config.initCommand && existsSync(sock)) {
    setTimeout(() => {
      const child = spawn({
        cmd: ["dtach", "-p", sock],
        stdin: "pipe",
        stdout: "ignore",
        stderr: "ignore",
      });
      child.stdin.write(config.initCommand + "\n");
      child.stdin.end();
    }, 300);
  }

  return { ok: true };
}

export async function renameSession(oldName: string, newName: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!SESSION_NAME_RE.test(newName)) {
    return { ok: false, error: "Lowercase letters, numbers, hyphens, and spaces (max 40 chars)" };
  }

  if (oldName === newName) return { ok: true };

  const oldSock = socketPath(oldName);
  const newSock = socketPath(newName);

  if (!existsSync(oldSock)) {
    return { ok: false, error: "Session not found" };
  }
  if (existsSync(newSock)) {
    return { ok: false, error: "Session already exists" };
  }

  // Rename socket and metadata files
  try {
    renameSync(oldSock, newSock);
    const oldMeta = metaPath(oldName);
    const newMeta = metaPath(newName);
    if (existsSync(oldMeta)) {
      renameSync(oldMeta, newMeta);
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e.message || "Failed to rename session" };
  }
}

export async function killSession(name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const sock = socketPath(name);
  if (!existsSync(sock) && !existsSync(metaPath(name))) {
    return { ok: false, error: "Session not found" };
  }

  // Kill the dtach process if we have its PID
  const meta = readMeta(name);
  if (meta.pid) {
    try {
      process.kill(meta.pid, "SIGTERM");
    } catch {
      // Process already gone
    }
  }

  // Clean up files
  try { unlinkSync(sock); } catch { /* already gone */ }
  try { unlinkSync(metaPath(name)); } catch { /* already gone */ }

  return { ok: true };
}

// Used by ttyd.ts to get the socket path for attaching
export function getSocketPath(name: string): string {
  return socketPath(name);
}

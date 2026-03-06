export interface Session {
  name: string;
  created: number;
  lastAttached: number;
  status: "running" | "idle";
}

const POLL_INTERVAL = 2000;

let sessions = $state<Session[]>([]);
let polling = false;
let timer: ReturnType<typeof setInterval> | null = null;

async function fetchSessions() {
  try {
    const res = await fetch("/api/sessions");
    if (res.ok) {
      sessions = await res.json();
    }
  } catch {
    // Backend unreachable — keep stale data
  }
}

export function startPolling() {
  if (polling) return;
  polling = true;
  fetchSessions();
  timer = setInterval(fetchSessions, POLL_INTERVAL);
}

export function stopPolling() {
  polling = false;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function getSessions(): Session[] {
  return sessions;
}

export async function createSession(name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const data = await res.json();
    return { ok: false, error: data.error || "Failed to create session" };
  }
  await fetchSessions();
  return { ok: true };
}

export async function renameSession(oldName: string, newName: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(oldName)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: newName }),
  });
  if (!res.ok) {
    const data = await res.json();
    return { ok: false, error: data.error || "Failed to rename session" };
  }
  await fetchSessions();
  return { ok: true };
}

export async function killSession(name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const data = await res.json();
    return { ok: false, error: data.error || "Failed to kill session" };
  }
  await fetchSessions();
  return { ok: true };
}

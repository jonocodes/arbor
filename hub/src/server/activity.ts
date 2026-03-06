// Tracks last output timestamp per session to determine running/idle status.

const ACTIVITY_WINDOW_MS = 2000;

const lastActive = new Map<string, number>();

export function recordActivity(sessionName: string) {
  lastActive.set(sessionName, Date.now());
}

export function isRunning(sessionName: string): boolean {
  const ts = lastActive.get(sessionName);
  if (!ts) return false;
  return Date.now() - ts < ACTIVITY_WINDOW_MS;
}

export function clearActivity(sessionName: string) {
  lastActive.delete(sessionName);
}

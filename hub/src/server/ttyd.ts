import { spawn, type Subprocess } from "bun";
import { getSocketPath } from "./sessions.ts";

interface TtydInstance {
  process: Subprocess;
  port: number;
  sessionName: string;
}

const instances = new Map<string, TtydInstance>();
const PORT_START = Number(process.env.ARBOR_TTYD_PORT_START) || 7900;
const usedPorts = new Set<number>();

function nextPort(): number {
  let port = PORT_START;
  while (usedPorts.has(port)) port++;
  usedPorts.add(port);
  return port;
}

function freePort(port: number) {
  usedPorts.delete(port);
}

export function ensureTtyd(sessionName: string): number {
  const existing = instances.get(sessionName);
  if (existing) return existing.port;

  const port = nextPort();
  const sock = getSocketPath(sessionName);

  const proc = spawn({
    cmd: [
      "ttyd",
      "--port", String(port),
      "--writable",
      "--once",
      "dtach", "-a", sock, "-Ez",
    ],
    stdout: "ignore",
    stderr: "ignore",
  });

  const instance: TtydInstance = { process: proc, port, sessionName };
  instances.set(sessionName, instance);

  // Clean up when ttyd exits (--once means it exits after client disconnects)
  proc.exited.then(() => {
    if (instances.get(sessionName) === instance) {
      instances.delete(sessionName);
      freePort(port);
    }
  });

  return port;
}

export function killTtyd(sessionName: string) {
  const instance = instances.get(sessionName);
  if (!instance) return;
  instances.delete(sessionName);
  freePort(instance.port);
  try {
    instance.process.kill();
  } catch {
    // Already exited
  }
}

export function killAllTtyd() {
  for (const [name] of instances) {
    killTtyd(name);
  }
}

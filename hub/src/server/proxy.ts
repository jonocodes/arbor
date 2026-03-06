import { ensureTtyd, killTtyd } from "./ttyd.ts";
import { recordActivity, clearActivity } from "./activity.ts";

async function fetchToken(port: number, attempts: number): Promise<string> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/token`);
      if (res.ok) {
        const data = await res.json() as { token: string };
        return data.token;
      }
    } catch {
      // ttyd not ready yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Failed to get ttyd token");
}

// Proxies a WebSocket connection to a ttyd instance for a given session.
// ttyd protocol:
//   Client→Server: text frames — first char is command type
//     JSON string with {AuthToken, columns, rows} as first message (init)
//     '0' + data = input
//     '1' + JSON = resize {columns, rows}
//   Server→Client: binary frames — first byte is message type
//     0 (0x30 '0') = output data
//     1 (0x31 '1') = window title
//     2 (0x32 '2') = preferences JSON
export function proxyToTtyd(
  sessionName: string,
  clientWs: { send(data: string | Buffer | ArrayBuffer): void; close(): void },
  onClose: () => void,
) {
  const port = ensureTtyd(sessionName);

  const upstream = { ws: null as WebSocket | null };
  const pendingMessages: (string | Buffer | ArrayBuffer)[] = [];
  let connected = false;

  // Fetch token then connect with "tty" subprotocol
  fetchToken(port, 15).then((token) => {
    const ttydUrl = `ws://127.0.0.1:${port}/ws?token=${token}`;
    const ws = new WebSocket(ttydUrl, ["tty"]);
    ws.binaryType = "arraybuffer";
    upstream.ws = ws;

    ws.addEventListener("open", () => {
      // Send auth + initial resize to ttyd
      // The browser client will send its own init message with columns/rows;
      // we intercept it and inject the real token
      connected = true;

      // Flush any messages that arrived before we connected
      for (const msg of pendingMessages) {
        ws.send(msg);
      }
      pendingMessages.length = 0;
    });

    ws.addEventListener("message", (e) => {
      // Forward ttyd output (binary frames) to browser client
      clientWs.send(e.data as ArrayBuffer);
      // Track activity: any output from ttyd means the session is active
      recordActivity(sessionName);
    });

    ws.addEventListener("close", () => {
      clientWs.close();
      onClose();
    });

    ws.addEventListener("error", () => {
      clientWs.close();
      onClose();
    });
  }).catch(() => {
    clientWs.close();
    onClose();
  });

  let firstMessage = true;

  return {
    onMessage(data: string | Buffer | ArrayBuffer) {
      // The first message from the client is the init JSON with AuthToken + dimensions.
      // We need to inject the real token (fetched from ttyd) into it.
      if (firstMessage && typeof data === "string") {
        firstMessage = false;
        try {
          const init = JSON.parse(data) as { AuthToken?: string; columns: number; rows: number };
          // Token is already in the URL, but ttyd also checks the JSON AuthToken
          // We'll forward it as-is since we fetched with the correct token
          const msg = JSON.stringify(init);
          if (connected && upstream.ws?.readyState === WebSocket.OPEN) {
            upstream.ws.send(msg);
          } else {
            pendingMessages.push(msg);
          }
        } catch {
          // Not JSON — forward as-is
          if (connected && upstream.ws?.readyState === WebSocket.OPEN) {
            upstream.ws.send(data);
          } else {
            pendingMessages.push(data);
          }
        }
        return;
      }

      // All subsequent messages: forward transparently
      if (connected && upstream.ws?.readyState === WebSocket.OPEN) {
        upstream.ws.send(data);
      } else {
        pendingMessages.push(data);
      }
    },
    onClose() {
      if (upstream.ws) {
        upstream.ws.close();
      }
      clearActivity(sessionName);
      killTtyd(sessionName);
    },
  };
}

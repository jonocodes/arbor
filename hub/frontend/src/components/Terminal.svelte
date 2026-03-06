<script lang="ts">
  import { onMount, onDestroy } from "svelte";
  import { Terminal } from "@xterm/xterm";
  import { FitAddon } from "@xterm/addon-fit";
  import "@xterm/xterm/css/xterm.css";

  interface Props {
    sessionName: string;
    visible: boolean;
  }

  let { sessionName, visible }: Props = $props();

  let containerEl: HTMLDivElement;
  let terminal: Terminal | null = null;
  let fitAddon: FitAddon | null = null;
  let ws: WebSocket | null = null;
  let initialized = false;

  // Tokyo Night theme for xterm
  const darkTheme = {
    background: "#1a1b26",
    foreground: "#a9b1d6",
    cursor: "#c0caf5",
    cursorAccent: "#1a1b26",
    selectionBackground: "#33467c",
    selectionForeground: "#a9b1d6",
    black: "#15161e",
    red: "#f7768e",
    green: "#9ece6a",
    yellow: "#e0af68",
    blue: "#7aa2f7",
    magenta: "#bb9af7",
    cyan: "#7dcfff",
    white: "#a9b1d6",
    brightBlack: "#414868",
    brightRed: "#f7768e",
    brightGreen: "#9ece6a",
    brightYellow: "#e0af68",
    brightBlue: "#7aa2f7",
    brightMagenta: "#bb9af7",
    brightCyan: "#7dcfff",
    brightWhite: "#c0caf5",
  };

  // Rosé Pine Dawn theme for xterm
  const lightTheme = {
    background: "#faf4ed",
    foreground: "#575279",
    cursor: "#575279",
    cursorAccent: "#faf4ed",
    selectionBackground: "#dfdad9",
    selectionForeground: "#575279",
    black: "#f2e9e1",
    red: "#b4637a",
    green: "#286983",
    yellow: "#ea9d34",
    blue: "#907aa9",
    magenta: "#d7827e",
    cyan: "#56949f",
    white: "#575279",
    brightBlack: "#9893a5",
    brightRed: "#b4637a",
    brightGreen: "#286983",
    brightYellow: "#ea9d34",
    brightBlue: "#907aa9",
    brightMagenta: "#d7827e",
    brightCyan: "#56949f",
    brightWhite: "#575279",
  };

  function getTheme() {
    const dataTheme = document.documentElement.getAttribute("data-theme");
    if (dataTheme === "light") return lightTheme;
    if (dataTheme === "dark") return darkTheme;
    return window.matchMedia("(prefers-color-scheme: light)").matches ? lightTheme : darkTheme;
  }

  // ttyd protocol:
  //   Client→Server: TEXT frames
  //     First message: JSON.stringify({AuthToken, columns, rows}) — init handshake
  //     '0' + data — keyboard input
  //     '1' + JSON — resize {columns, rows}
  //   Server→Client: BINARY frames (ArrayBuffer)
  //     byte 0x30 ('0') + data — terminal output
  //     byte 0x31 ('1') + string — window title
  //     byte 0x32 ('2') + JSON — preferences

  function init() {
    if (initialized || !containerEl) return;
    initialized = true;

    terminal = new Terminal({
      theme: getTheme(),
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Menlo, monospace",
      fontSize: 14,
      cursorBlink: true,
      allowProposedApi: true,
      scrollback: 5000,
    });

    fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(containerEl);

    // Fit after a frame so the container has dimensions
    requestAnimationFrame(() => {
      fitAddon?.fit();
      connectWs();
    });

    // Send keyboard input to ttyd as text frame: '0' + data
    terminal.onData((data) => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send('0' + data);
      }
    });

    // Send binary input (e.g. from paste) as text frame: '0' + data
    terminal.onBinary((data) => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send('0' + data);
      }
    });
  }

  function connectWs() {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${location.host}/term/${encodeURIComponent(sessionName)}`;
    ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";

    ws.addEventListener("open", () => {
      // Send ttyd init handshake: JSON with AuthToken + initial dimensions
      if (terminal && fitAddon) {
        fitAddon.fit();
        const initMsg = JSON.stringify({
          AuthToken: "",
          columns: terminal.cols,
          rows: terminal.rows,
        });
        ws!.send(initMsg);
      }
    });

    ws.addEventListener("message", (e) => {
      if (e.data instanceof ArrayBuffer) {
        const view = new Uint8Array(e.data);
        if (view.length < 1) return;
        const msgType = view[0];
        if (msgType === 0x30) {
          // '0' = terminal output
          terminal?.write(view.slice(1));
        }
        // 0x31 = title, 0x32 = preferences — ignored for now
      }
    });

    ws.addEventListener("close", () => {
      // Could show reconnect UI here
    });
  }

  function handleResize() {
    if (!visible || !fitAddon || !terminal) return;
    fitAddon.fit();
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send('1' + JSON.stringify({ columns: terminal.cols, rows: terminal.rows }));
    }
  }

  // Watch theme changes
  function updateTheme() {
    if (terminal) {
      terminal.options.theme = getTheme();
    }
  }

  $effect(() => {
    // Re-fit when becoming visible
    if (visible && fitAddon && terminal) {
      requestAnimationFrame(() => {
        fitAddon?.fit();
        terminal?.focus();
      });
    }
  });

  onMount(() => {
    // Observe data-theme changes on <html>
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Also listen for system preference changes
    const mql = window.matchMedia("(prefers-color-scheme: light)");
    mql.addEventListener("change", updateTheme);

    return () => {
      observer.disconnect();
      mql.removeEventListener("change", updateTheme);
    };
  });

  onDestroy(() => {
    ws?.close();
    terminal?.dispose();
  });

  // Lazy init: only create terminal when first made visible
  $effect(() => {
    if (visible && !initialized) {
      // Need to wait for the DOM element
      requestAnimationFrame(() => init());
    }
  });
</script>

<svelte:window onresize={handleResize} />

<div
  class="terminal-container"
  class:hidden={!visible}
  bind:this={containerEl}
></div>

<style>
  .terminal-container {
    width: 100%;
    height: 100%;
    padding: 4px;
    box-sizing: border-box;
  }

  .terminal-container.hidden {
    display: none;
  }

  /* Ensure xterm fills the container */
  .terminal-container :global(.xterm) {
    height: 100%;
  }
</style>

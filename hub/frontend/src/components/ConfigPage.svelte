<script lang="ts">
  import { onMount, onDestroy } from "svelte";

  interface Config {
    shell: string;
    startDir: string;
    theme: "system" | "dark" | "light";
  }

  interface InfoData {
    systemUptime: number;
    serverStartedAt: number;
    serverUptime: number;
    memory: {
      total: number;
      free: number;
      used: number;
    };
    sessions: {
      name: string;
      status: string;
      socketPath: string;
    }[];
  }

  interface Props {
    theme: "system" | "dark" | "light";
    onThemeChange: (theme: "system" | "dark" | "light") => void;
  }

  let { theme, onThemeChange }: Props = $props();

  let config = $state<Config | null>(null);
  let info = $state<InfoData | null>(null);
  let saving = $state(false);
  let saved = $state(false);
  let timer: ReturnType<typeof setInterval> | null = null;

  // Local form state
  let shell = $state("");
  let startDir = $state("");
  let initCommand = $state("");
  let defaultShell = $state("");
  let defaultStartDir = $state("");

  function fmt(bytes: number): string {
    if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toFixed(1) + " GB";
    if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toFixed(0) + " MB";
    return (bytes / 1024).toFixed(0) + " KB";
  }

  function fmtDuration(ms: number): string {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d}d ${h % 24}h ${m % 60}m`;
    if (h > 0) return `${h}h ${m % 60}m ${s % 60}s`;
    if (m > 0) return `${m}m ${s % 60}s`;
    return `${s}s`;
  }

  async function fetchInfo() {
    try {
      const res = await fetch("/api/info");
      if (res.ok) info = await res.json();
    } catch { /* ignore */ }
  }

  async function fetchConfig() {
    try {
      const res = await fetch("/api/config");
      if (res.ok) {
        const data = await res.json();
        config = data;
        shell = data.shell;
        startDir = data.startDir;
        initCommand = data.initCommand || "";
        if (data.defaults) {
          defaultShell = data.defaults.shell;
          defaultStartDir = data.defaults.startDir;
        }
      }
    } catch { /* ignore */ }
  }

  async function saveConfig() {
    saving = true;
    saved = false;
    try {
      const res = await fetch("/api/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shell, startDir, initCommand, theme }),
      });
      if (res.ok) {
        config = await res.json();
        saved = true;
        setTimeout(() => saved = false, 2000);
      }
    } catch { /* ignore */ }
    saving = false;
  }

  function handleThemeChange(newTheme: "system" | "dark" | "light") {
    onThemeChange(newTheme);
  }

  onMount(() => {
    fetchConfig();
    fetchInfo();
    timer = setInterval(fetchInfo, 5000);
  });

  onDestroy(() => {
    if (timer) clearInterval(timer);
  });
</script>

<div class="config-page">
  <h2>Config</h2>

  <section>
    <h3>Preferences</h3>

    <div class="field">
      <label for="shell">Shell</label>
      <input
        id="shell"
        type="text"
        bind:value={shell}
        placeholder={defaultShell || "$SHELL"}
      />
      <span class="hint">Leave empty for default ({defaultShell || "$SHELL"})</span>
    </div>

    <div class="field">
      <label for="startDir">Start directory</label>
      <input
        id="startDir"
        type="text"
        bind:value={startDir}
        placeholder={defaultStartDir || "$HOME"}
      />
      <span class="hint">Leave empty for default ({defaultStartDir || "$HOME"})</span>
    </div>

    <div class="field">
      <label for="initCommand">Init command</label>
      <input
        id="initCommand"
        type="text"
        bind:value={initCommand}
        placeholder="none"
      />
      <span class="hint">Runs before the shell starts (e.g. pwd, ls, neofetch)</span>
    </div>

    <div class="field">
      <label>Theme</label>
      <div class="theme-options">
        <button
          class="theme-opt"
          class:active={theme === "system"}
          onclick={() => handleThemeChange("system")}
        >System</button>
        <button
          class="theme-opt"
          class:active={theme === "dark"}
          onclick={() => handleThemeChange("dark")}
        >Dark</button>
        <button
          class="theme-opt"
          class:active={theme === "light"}
          onclick={() => handleThemeChange("light")}
        >Light</button>
      </div>
    </div>

    <div class="actions">
      <button class="save-btn" onclick={saveConfig} disabled={saving}>
        {saving ? "Saving..." : "Save"}
      </button>
      {#if saved}
        <span class="saved-msg">Saved</span>
      {/if}
    </div>
  </section>

  <section>
    <h3>System Info</h3>
    {#if info}
      <div class="info-group">
        <h4>Uptime</h4>
        <dl>
          <dt>System</dt>
          <dd>{fmtDuration(info.systemUptime)}</dd>
          <dt>Server</dt>
          <dd>{fmtDuration(info.serverUptime)}</dd>
        </dl>
      </div>

      <div class="info-group">
        <h4>Memory</h4>
        <dl>
          <dt>Used</dt>
          <dd>{fmt(info.memory.used)}</dd>
          <dt>Free</dt>
          <dd>{fmt(info.memory.free)}</dd>
          <dt>Total</dt>
          <dd>{fmt(info.memory.total)}</dd>
        </dl>
      </div>

      <div class="info-group">
        <h4>Sessions ({info.sessions.length})</h4>
        {#if info.sessions.length === 0}
          <p class="muted">No sessions</p>
        {:else}
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Socket</th>
              </tr>
            </thead>
            <tbody>
              {#each info.sessions as session}
                <tr>
                  <td>{session.name}</td>
                  <td class="status" class:running={session.status === "running"}>{session.status}</td>
                  <td class="path">{session.socketPath}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </div>
    {:else}
      <p class="muted">Loading...</p>
    {/if}
  </section>
</div>

<style>
  .config-page {
    padding: 24px 32px;
    width: 100%;
    max-width: 700px;
    overflow-y: auto;
    color: var(--fg-primary);
  }

  h2 {
    font-size: 1.125rem;
    font-weight: 600;
    margin: 0 0 20px 0;
  }

  h3 {
    font-size: 0.8125rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--fg-secondary);
    margin: 0 0 12px 0;
  }

  h4 {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--fg-secondary);
    margin: 0 0 6px 0;
  }

  section {
    margin-bottom: 28px;
  }

  .field {
    margin-bottom: 14px;
  }

  .field label {
    display: block;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--fg-primary);
    margin-bottom: 4px;
  }

  .field input {
    width: 100%;
    max-width: 360px;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--bg-secondary);
    color: var(--fg-primary);
    font-size: 0.8125rem;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    outline: none;
  }

  .field input:focus {
    border-color: var(--accent);
  }

  .field input::placeholder {
    color: var(--fg-secondary);
    opacity: 0.6;
  }

  .hint {
    display: block;
    font-size: 0.6875rem;
    color: var(--fg-secondary);
    margin-top: 2px;
  }

  .theme-options {
    display: flex;
    gap: 6px;
  }

  .theme-opt {
    padding: 5px 14px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--bg-secondary);
    color: var(--fg-secondary);
    font-size: 0.8125rem;
    cursor: pointer;
  }

  .theme-opt:hover {
    color: var(--fg-primary);
    border-color: var(--fg-secondary);
  }

  .theme-opt.active {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--bg-hover);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 4px;
  }

  .save-btn {
    padding: 6px 20px;
    border: none;
    border-radius: 6px;
    background: var(--accent);
    color: #fff;
    font-size: 0.8125rem;
    font-weight: 500;
    cursor: pointer;
  }

  .save-btn:hover {
    opacity: 0.9;
  }

  .save-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .saved-msg {
    font-size: 0.75rem;
    color: var(--green);
  }

  .info-group {
    margin-bottom: 16px;
  }

  dl {
    display: grid;
    grid-template-columns: 80px 1fr;
    gap: 4px 12px;
    margin: 0;
    font-size: 0.8125rem;
  }

  dt {
    color: var(--fg-secondary);
  }

  dd {
    margin: 0;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    font-size: 0.8125rem;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8125rem;
  }

  th {
    text-align: left;
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
    color: var(--fg-secondary);
    font-weight: 500;
  }

  td {
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
  }

  .path {
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    font-size: 0.75rem;
    color: var(--fg-secondary);
    word-break: break-all;
  }

  .status {
    color: var(--fg-secondary);
  }

  .status.running {
    color: var(--green);
  }

  .muted {
    color: var(--fg-secondary);
    font-size: 0.8125rem;
  }
</style>

<script lang="ts">
  import { onMount, onDestroy } from "svelte";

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

  let info = $state<InfoData | null>(null);
  let webStartedAt = Date.now();
  let webUptime = $state(0);
  let timer: ReturnType<typeof setInterval> | null = null;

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
    webUptime = Date.now() - webStartedAt;
  }

  onMount(() => {
    fetchInfo();
    timer = setInterval(fetchInfo, 5000);
  });

  onDestroy(() => {
    if (timer) clearInterval(timer);
  });
</script>

<div class="info-page">
  <h2>System Info</h2>

  {#if info}
    <section>
      <h3>Uptime</h3>
      <dl>
        <dt>System</dt>
        <dd>{fmtDuration(info.systemUptime)}</dd>
        <dt>Server</dt>
        <dd>{fmtDuration(info.serverUptime)}</dd>
        <dt>Web</dt>
        <dd>{fmtDuration(webUptime)}</dd>
      </dl>
    </section>

    <section>
      <h3>Memory</h3>
      <dl>
        <dt>Used</dt>
        <dd>{fmt(info.memory.used)}</dd>
        <dt>Free</dt>
        <dd>{fmt(info.memory.free)}</dd>
        <dt>Total</dt>
        <dd>{fmt(info.memory.total)}</dd>
      </dl>
    </section>

    <section>
      <h3>Sessions ({info.sessions.length})</h3>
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
    </section>
  {:else}
    <p class="muted">Loading...</p>
  {/if}
</div>

<style>
  .info-page {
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
    margin: 0 0 8px 0;
  }

  section {
    margin-bottom: 24px;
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

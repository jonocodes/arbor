<script lang="ts">
  import { onMount, onDestroy } from "svelte";
  import SessionItem from "./SessionItem.svelte";
  import NewSessionInput from "./NewSessionInput.svelte";
  import { getSessions, startPolling, stopPolling, killSession } from "../stores/sessions.svelte.ts";

  interface Props {
    collapsed: boolean;
    mobileOpen: boolean;
    activeSession: string | null;
    onSelect: (name: string) => void;
    onToggle: () => void;
    theme: "system" | "dark" | "light";
    onToggleTheme: () => void;
    onShowInfo: () => void;
  }

  let { collapsed, mobileOpen, activeSession, onSelect, onToggle, theme, onToggleTheme, onShowInfo }: Props = $props();

  // Resolve effective theme for the icon
  function isDark(t: "system" | "dark" | "light"): boolean {
    if (t === "dark") return true;
    if (t === "light") return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  let showNewInput = $state(false);
  let confirmingKill = $state<string | null>(null);

  onMount(() => startPolling());
  onDestroy(() => stopPolling());

  function handleNewSession() {
    if (collapsed) {
      // Expand sidebar first on collapsed state
      onToggle();
    }
    showNewInput = true;
  }

  function handleCreated(name: string) {
    showNewInput = false;
    onSelect(name);
  }

  function handleCloseClick(name: string) {
    confirmingKill = name;
  }

  async function handleConfirmKill(name: string) {
    await killSession(name);
    confirmingKill = null;
    // If we killed the active session, select the first remaining or null
    if (activeSession === name) {
      const remaining = getSessions().filter((s) => s.name !== name);
      onSelect(remaining.length > 0 ? remaining[0].name : "");
    }
  }

  function handleCancelKill() {
    confirmingKill = null;
  }

  function handleRenamed(oldName: string, newName: string) {
    if (activeSession === oldName) {
      onSelect(newName);
    }
  }
</script>

<aside
  class="sidebar"
  class:collapsed
  class:mobile-open={mobileOpen}
>
  <div class="sidebar-header">
    <button class="toggle-btn" onclick={onToggle} title="Toggle sidebar">
      ≡
    </button>
    {#if !collapsed}
      <span class="brand">Arbor</span>
      <span class="header-spacer"></span>
    {/if}
    <button class="theme-btn" onclick={onToggleTheme} title="Toggle theme">
      {isDark(theme) ? "☀" : "☾"}
    </button>
  </div>

  <div class="session-list">
    {#each getSessions() as session}
      {#if confirmingKill === session.name}
        <div class="kill-confirm">
          <span class="kill-text">Kill {session.name}?</span>
          <div class="kill-actions">
            <button class="kill-btn" onclick={() => handleConfirmKill(session.name)}>Kill</button>
            <button class="cancel-btn" onclick={handleCancelKill}>Cancel</button>
          </div>
        </div>
      {:else}
        <SessionItem
          name={session.name}
          status={session.status}
          active={session.name === activeSession}
          {collapsed}
          onSelect={() => onSelect(session.name)}
          onClose={() => handleCloseClick(session.name)}
          onRenamed={handleRenamed}
        />
      {/if}
    {/each}

    {#if getSessions().length === 0 && !showNewInput}
      {#if !collapsed}
        <div class="empty-state">No sessions. Create one with + New.</div>
      {/if}
    {/if}
  </div>

  {#if showNewInput}
    <NewSessionInput
      {collapsed}
      onCreated={handleCreated}
      onCancel={() => showNewInput = false}
    />
  {/if}

  <div class="sidebar-footer">
    <button
      class="new-session-btn"
      class:collapsed
      onclick={handleNewSession}
      title="New session"
    >
      {#if collapsed}
        +
      {:else}
        + New
      {/if}
    </button>
    <button
      class="info-btn"
      class:collapsed
      onclick={onShowInfo}
      title="Config"
    >
      {#if collapsed}
        ⚙
      {:else}
        Config
      {/if}
    </button>
  </div>
</aside>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    width: 220px;
    min-width: 220px;
    height: 100%;
    background: var(--bg-sidebar);
    border-right: 1px solid var(--border);
    transition: width 0.15s ease, min-width 0.15s ease;
    z-index: 20;
  }

  .sidebar.collapsed {
    width: 48px;
    min-width: 48px;
  }

  .sidebar-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px;
    border-bottom: 1px solid var(--border);
  }

  .toggle-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: none;
    background: transparent;
    color: var(--fg-primary);
    cursor: pointer;
    border-radius: 6px;
    font-size: 1.125rem;
    flex-shrink: 0;
  }

  .toggle-btn:hover {
    background: var(--bg-hover);
  }

  .brand {
    font-weight: 600;
    font-size: 0.875rem;
    color: var(--fg-primary);
  }

  .header-spacer {
    flex: 1;
  }

  .theme-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: none;
    background: transparent;
    color: var(--fg-secondary);
    cursor: pointer;
    border-radius: 6px;
    font-size: 0.875rem;
    flex-shrink: 0;
  }

  .theme-btn:hover {
    background: var(--bg-hover);
    color: var(--fg-primary);
  }

  .empty-state {
    padding: 12px;
    font-size: 0.75rem;
    color: var(--fg-secondary);
    text-align: center;
  }

  .kill-confirm {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 6px;
    background: var(--bg-hover);
  }

  .kill-text {
    font-size: 0.75rem;
    color: var(--fg-primary);
  }

  .kill-actions {
    display: flex;
    gap: 6px;
  }

  .kill-btn, .cancel-btn {
    flex: 1;
    padding: 4px 8px;
    border: none;
    border-radius: 4px;
    font-size: 0.6875rem;
    cursor: pointer;
  }

  .kill-btn {
    background: var(--red);
    color: #fff;
  }

  .kill-btn:hover {
    opacity: 0.9;
  }

  .cancel-btn {
    background: var(--bg-secondary);
    color: var(--fg-secondary);
  }

  .cancel-btn:hover {
    color: var(--fg-primary);
  }

  .session-list {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sidebar-footer {
    padding: 8px;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .new-session-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    padding: 8px 12px;
    border: 1px dashed var(--border);
    background: transparent;
    color: var(--fg-secondary);
    cursor: pointer;
    border-radius: 6px;
    font-size: 0.8125rem;
    gap: 4px;
  }

  .new-session-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--bg-hover);
  }

  .new-session-btn.collapsed {
    padding: 8px;
    font-size: 1.125rem;
  }

  .info-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    padding: 6px 12px;
    border: none;
    background: transparent;
    color: var(--fg-secondary);
    cursor: pointer;
    border-radius: 6px;
    font-size: 0.75rem;
  }

  .info-btn:hover {
    color: var(--fg-primary);
    background: var(--bg-hover);
  }

  .info-btn.collapsed {
    padding: 6px;
    font-size: 0.75rem;
    font-style: italic;
  }

  /* Mobile: hidden by default, overlay when open */
  @media (max-width: 767px) {
    .sidebar {
      position: fixed;
      left: 0;
      top: 0;
      bottom: 0;
      transform: translateX(-100%);
      transition: transform 0.2s ease;
      width: 260px;
      min-width: 260px;
    }

    .sidebar.mobile-open {
      transform: translateX(0);
    }

    .sidebar.collapsed {
      width: 260px;
      min-width: 260px;
    }
  }
</style>

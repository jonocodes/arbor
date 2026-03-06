<script lang="ts">
  import Sidebar from "./components/Sidebar.svelte";
  import TerminalView from "./components/Terminal.svelte";
  import ConfigPage from "./components/ConfigPage.svelte";
  import { getSessions } from "./stores/sessions.svelte.ts";
  import { onMount } from "svelte";

  let activeSession = $state<string | null>(null);
  let showConfig = $state(false);
  // Track which sessions have been opened (for lazy init)
  let openedSessions = $state<Set<string>>(new Set());
  let sidebarCollapsed = $state(false);
  let sidebarMobileOpen = $state(false);

  // Theme: "system" follows prefers-color-scheme, "dark"/"light" are manual overrides
  let theme = $state<"system" | "dark" | "light">("system");

  function applyTheme(t: "system" | "dark" | "light") {
    theme = t;
    if (t === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", t);
    }
  }

  function onToggleTheme() {
    if (theme === "system") {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      applyTheme(systemDark ? "light" : "dark");
    } else if (theme === "light") {
      applyTheme("dark");
    } else {
      applyTheme("light");
    }
  }

  // Load saved theme on startup
  onMount(async () => {
    try {
      const res = await fetch("/api/config");
      if (res.ok) {
        const config = await res.json();
        if (config.theme && config.theme !== "system") {
          applyTheme(config.theme);
        }
      }
    } catch { /* ignore */ }
  });

  function onSelectSession(name: string) {
    activeSession = name || null;
    showConfig = false;
    if (name) {
      openedSessions.add(name);
    }
    sidebarMobileOpen = false;
  }

  function onShowInfo() {
    showConfig = true;
    activeSession = null;
    sidebarMobileOpen = false;
  }

  function onToggleSidebar() {
    // On mobile, toggle overlay; on desktop, toggle collapse
    if (window.innerWidth < 768) {
      sidebarMobileOpen = !sidebarMobileOpen;
    } else {
      sidebarCollapsed = !sidebarCollapsed;
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      if (sidebarMobileOpen) {
        sidebarMobileOpen = false;
      } else {
        sidebarCollapsed = true;
      }
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="app-layout">
  <!-- Mobile backdrop -->
  {#if sidebarMobileOpen}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="backdrop" onclick={() => sidebarMobileOpen = false} onkeydown={() => {}}></div>
  {/if}

  <Sidebar
    collapsed={sidebarCollapsed}
    mobileOpen={sidebarMobileOpen}
    {activeSession}
    onSelect={onSelectSession}
    onToggle={onToggleSidebar}
    {theme}
    onToggleTheme={onToggleTheme}
    {onShowInfo}
  />

  <!-- Mobile menu button (visible only on mobile when sidebar is hidden) -->
  <button class="mobile-menu-btn" onclick={onToggleSidebar} title="Open sidebar">≡</button>

  <main class="main-area">
    {#if showConfig}
      <ConfigPage {theme} onThemeChange={applyTheme} />
    {:else if activeSession}
      {#each getSessions() as session}
        {#if openedSessions.has(session.name)}
          <TerminalView
            sessionName={session.name}
            visible={session.name === activeSession}
          />
        {/if}
      {/each}
    {:else}
      <div class="empty-state">
        <span>Select a session or create a new one</span>
      </div>
    {/if}
  </main>
</div>

<style>
  .app-layout {
    display: flex;
    height: 100%;
    width: 100%;
    position: relative;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 10;
  }

  .main-area {
    flex: 1;
    display: flex;
    min-width: 0;
    background: var(--bg-primary);
    position: relative;
  }

  .empty-state {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    color: var(--fg-secondary);
    font-size: 0.875rem;
  }

  .mobile-menu-btn {
    display: none;
    position: fixed;
    top: 12px;
    left: 12px;
    z-index: 5;
    width: 36px;
    height: 36px;
    border: none;
    background: var(--bg-secondary);
    color: var(--fg-primary);
    cursor: pointer;
    border-radius: 8px;
    font-size: 1.25rem;
    align-items: center;
    justify-content: center;
  }

  .mobile-menu-btn:hover {
    background: var(--bg-hover);
  }

  @media (max-width: 767px) {
    .main-area {
      width: 100%;
    }
    .mobile-menu-btn {
      display: flex;
    }
  }
</style>

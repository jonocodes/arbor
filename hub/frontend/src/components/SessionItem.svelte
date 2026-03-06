<script lang="ts">
  import StatusDot from "./StatusDot.svelte";
  import { renameSession } from "../stores/sessions.svelte.ts";

  interface Props {
    name: string;
    status: "running" | "idle" | "attention";
    active: boolean;
    collapsed: boolean;
    onSelect: () => void;
    onClose: () => void;
    onRenamed: (oldName: string, newName: string) => void;
  }

  let { name, status, active, collapsed, onSelect, onClose, onRenamed }: Props = $props();

  let editing = $state(false);
  let editValue = $state("");
  let editError = $state<string | null>(null);
  let inputEl = $state<HTMLInputElement | null>(null);

  const VALID = /^[a-z0-9][a-z0-9 -]*$/;

  function startEditing(e: MouseEvent) {
    e.stopPropagation();
    editing = true;
    editValue = name;
    editError = null;
    // Focus after Svelte renders the input
    requestAnimationFrame(() => inputEl?.select());
  }

  async function commitRename() {
    const trimmed = editValue.trim();
    if (!trimmed || trimmed === name) {
      editing = false;
      return;
    }
    if (!VALID.test(trimmed) || trimmed.length > 40) {
      editError = "Lowercase, numbers, hyphens, spaces (max 40)";
      return;
    }
    const result = await renameSession(name, trimmed);
    if (result.ok) {
      onRenamed(name, trimmed);
      editing = false;
    } else {
      editError = result.error;
    }
  }

  function onEditKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      commitRename();
    } else if (e.key === "Escape") {
      editing = false;
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="session-item"
  class:active
  class:collapsed
  onclick={onSelect}
  onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(); }}
  role="button"
  tabindex="0"
  title={name}
>
  <StatusDot {status} />
  {#if !collapsed}
    {#if editing}
      <div class="edit-wrap" onclick={(e) => e.stopPropagation()}>
        <input
          class="edit-input"
          bind:this={inputEl}
          bind:value={editValue}
          onkeydown={onEditKeydown}
          onblur={commitRename}
          maxlength={40}
        />
        {#if editError}
          <span class="edit-error">{editError}</span>
        {/if}
      </div>
    {:else}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="name" ondblclick={startEditing}>{name}</span>
    {/if}
    <button
      class="close-btn"
      onclick={(e) => { e.stopPropagation(); onClose(); }}
      title="Kill session"
    >×</button>
  {/if}
</div>

<style>
  .session-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    width: 100%;
    border: none;
    background: transparent;
    color: var(--fg-primary);
    cursor: pointer;
    border-radius: 6px;
    font-size: 0.8125rem;
    text-align: left;
    position: relative;
  }

  .session-item:hover {
    background: var(--bg-hover);
  }

  .session-item.active {
    background: var(--bg-active);
  }

  .session-item.collapsed {
    justify-content: center;
    padding: 8px;
  }

  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .edit-wrap {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .edit-input {
    width: 100%;
    padding: 2px 4px;
    border: 1px solid var(--accent);
    background: var(--bg-secondary);
    color: var(--fg-primary);
    border-radius: 4px;
    font-size: 0.8125rem;
    outline: none;
    box-sizing: border-box;
  }

  .edit-error {
    font-size: 0.625rem;
    color: var(--red);
    margin-top: 2px;
  }

  .close-btn {
    display: none;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border: none;
    background: transparent;
    color: var(--fg-secondary);
    cursor: pointer;
    border-radius: 4px;
    font-size: 1rem;
    line-height: 1;
    padding: 0;
    flex-shrink: 0;
  }

  .session-item:hover .close-btn,
  .session-item:focus-within .close-btn {
    display: flex;
  }

  .close-btn:hover {
    background: var(--bg-hover);
    color: var(--red);
  }

  /* Always show close button on mobile */
  @media (max-width: 767px) {
    .close-btn {
      display: flex;
    }
  }
</style>

<script lang="ts">
  import { createSession } from "../stores/sessions.svelte.ts";

  interface Props {
    collapsed: boolean;
    onCreated: (name: string) => void;
    onCancel: () => void;
  }

  let { collapsed, onCreated, onCancel }: Props = $props();

  const MONTHS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];

  function generateName(): string {
    const now = new Date();
    const mon = MONTHS[now.getMonth()];
    const day = String(now.getDate()).padStart(2, "0");
    const hr = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    const sec = String(now.getSeconds()).padStart(2, "0");
    return `${mon}${day}-${hr}${min}${sec}`;
  }

  let name = $state(generateName());
  let error = $state<string | null>(null);
  let submitting = $state(false);
  let inputEl = $state<HTMLInputElement | null>(null);

  $effect(() => {
    if (inputEl) {
      inputEl.focus();
      inputEl.select();
    }
  });

  const VALID = /^[a-z0-9][a-z0-9 -]*$/;

  async function submit() {
    const trimmed = name.trim();
    if (!VALID.test(trimmed) || trimmed.length > 40) {
      error = "Lowercase letters, numbers, hyphens, spaces (max 40)";
      return;
    }
    error = null;
    submitting = true;
    const result = await createSession(trimmed);
    submitting = false;
    if (result.ok) {
      onCreated(trimmed);
    } else {
      error = result.error;
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape") {
      onCancel();
    }
  }
</script>

{#if !collapsed}
  <div class="new-session-input">
    <input
      type="text"
      bind:value={name}
      bind:this={inputEl}
      onkeydown={onKeydown}
      maxlength={40}
      disabled={submitting}
    />
    {#if error}
      <span class="error">{error}</span>
    {/if}
  </div>
{/if}

<style>
  .new-session-input {
    padding: 4px 8px;
  }

  input {
    width: 100%;
    padding: 6px 10px;
    border: 1px solid var(--border);
    background: var(--bg-secondary);
    color: var(--fg-primary);
    border-radius: 6px;
    font-size: 0.8125rem;
    outline: none;
    box-sizing: border-box;
  }

  input:focus {
    border-color: var(--accent);
  }

  input:disabled {
    opacity: 0.5;
  }

  .error {
    display: block;
    font-size: 0.6875rem;
    color: var(--red);
    margin-top: 4px;
    padding: 0 2px;
  }
</style>

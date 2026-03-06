<script lang="ts">
  interface Props {
    status: "running" | "idle" | "attention";
  }

  let { status }: Props = $props();
</script>

<span
  class="dot"
  class:running={status === "running"}
  class:idle={status === "idle"}
  class:attention={status === "attention"}
  title={status}
></span>

<style>
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
    transition: background-color 0.3s ease;
  }

  .running {
    background-color: var(--green);
  }

  .idle {
    background-color: var(--fg-muted);
  }

  .attention {
    background-color: var(--amber);
  }
</style>

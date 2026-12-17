<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    hint?: string;
  }

  let { label, checked = $bindable(), hint }: Props = $props();
</script>

<label class="check">
  <input type="checkbox" bind:checked />
  <span>
    {label}
    {#if hint}<small>{hint}</small>{/if}
  </span>
</label>

<style>
  .check {
    display: flex;
    gap: var(--space-2);
    align-items: flex-start;
  }
  input {
    accent-color: var(--accent);
    margin-top: 2px;
  }
  span {
    display: flex;
    flex-direction: column;
  }
  small {
    font-size: var(--text-xs);
    line-height: var(--lh-xs);
    color: var(--fg-subtle);
  }
</style>

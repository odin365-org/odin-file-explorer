<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  interface Props extends HTMLInputAttributes {
    label: string;
    value: string;
    hint?: string;
    error?: string | null;
    element?: HTMLInputElement;
  }

  let {
    label,
    value = $bindable(),
    hint,
    error = null,
    element = $bindable(),
    id = `field-${Math.random().toString(36).slice(2, 9)}`,
    ...rest
  }: Props = $props();
</script>

<div class="field">
  <label for={id}>{label}</label>
  <input
    {id}
    bind:this={element}
    bind:value
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={hint || error ? `${id}-note` : undefined}
    spellcheck="false"
    autocomplete="off"
    {...rest}
  />
  {#if error}
    <p class="note error" id="{id}-note">{error}</p>
  {:else if hint}
    <p class="note" id="{id}-note">{hint}</p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  label {
    font-size: var(--text-sm);
    line-height: var(--lh-sm);
    color: var(--fg-muted);
    font-weight: var(--weight-medium);
  }
  input {
    height: var(--control-md);
    padding: 0 var(--space-2);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }
  input:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--focus-halo);
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .note {
    margin: 0;
    font-size: var(--text-xs);
    line-height: var(--lh-xs);
    color: var(--fg-subtle);
  }
  .note.error {
    color: var(--danger-fg);
  }
</style>

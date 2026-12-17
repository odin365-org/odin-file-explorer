<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    variant?: 'default' | 'primary' | 'danger' | 'ghost';
    children: Snippet;
  }

  let { variant = 'default', type = 'button', children, ...rest }: Props = $props();
</script>

<button class="btn {variant}" {type} {...rest}>{@render children()}</button>

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    height: var(--control-md);
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    border: 1px solid var(--border-strong);
    background: var(--bg-elevated);
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    transition: background var(--dur-fast) var(--ease);
  }
  .btn:hover:not(:disabled) {
    background: var(--bg-hover-solid);
  }
  .btn:active:not(:disabled) {
    background: var(--bg-active);
  }
  .btn:disabled {
    color: var(--fg-disabled);
  }
  .primary {
    background: var(--accent);
    border-color: transparent;
    color: var(--on-accent);
  }
  .primary:hover:not(:disabled) {
    background: var(--accent-hover);
  }
  .danger {
    background: var(--danger);
    border-color: transparent;
    color: var(--on-danger);
  }
  .danger:hover:not(:disabled) {
    background: var(--danger-hover);
  }
  .primary:disabled,
  .danger:disabled {
    background: var(--bg-muted);
    color: var(--fg-disabled);
  }
  .ghost {
    border-color: transparent;
    background: transparent;
  }
  .ghost:hover:not(:disabled) {
    background: var(--bg-hover);
  }
</style>

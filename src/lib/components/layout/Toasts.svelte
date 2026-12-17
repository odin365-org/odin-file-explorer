<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import Copy from '@lucide/svelte/icons/copy';
  import X from '@lucide/svelte/icons/x';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each ui.toasts as toast (toast.id)}
    <div class="toast" data-tone={toast.tone}>
      {#if toast.tone === 'error'}<Icon icon={CircleAlert} />{/if}
      <div class="body">
        <span>{toast.message}</span>
        {#if toast.detail}<code>{toast.detail}</code>{/if}
      </div>
      {#if toast.detail}
        <button
          aria-label={i18n.t('errors.copyDetails')}
          title={i18n.t('errors.copyDetails')}
          onclick={() => actions.copyText(toast.detail ?? '')}
        >
          <Icon icon={Copy} size="sm" />
        </button>
      {/if}
      <button aria-label={i18n.t('settings.close')} onclick={() => ui.dismiss(toast.id)}>
        <Icon icon={X} size="sm" />
      </button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    z-index: var(--z-toast);
    left: 50%;
    bottom: calc(var(--statusbar-h) + var(--space-3));
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    pointer-events: none;
  }
  .toast {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: min(520px, calc(100vw - var(--space-8)));
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-popover);
    pointer-events: auto;
  }
  .toast[data-tone='error'] > :global(.icon) {
    color: var(--danger-fg);
  }
  .body {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    color: var(--fg-subtle);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-sm);
    height: var(--control-sm);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--fg-muted);
  }
  button:hover {
    background: var(--bg-hover);
    color: var(--fg);
  }
  @media (prefers-reduced-motion: no-preference) {
    .toast {
      animation: toast-in var(--dur-base) var(--ease);
    }
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(var(--space-2));
    }
  }
</style>

<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Copy from '@lucide/svelte/icons/copy';
  import Download from '@lucide/svelte/icons/download';
  import Info from '@lucide/svelte/icons/info';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import X from '@lucide/svelte/icons/x';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui, type ToastIcon } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';

  const icons = {
    info: Info,
    ok: CircleCheck,
    copy: Copy,
    trash: Trash2,
    upload: Upload,
    download: Download,
    error: CircleAlert,
  } satisfies Record<ToastIcon, typeof Info>;
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each ui.toasts as toast (toast.id)}
    <div class="toast">
      <Icon icon={icons[toast.icon]} />
      <span class="toast-text" title={toast.detail}>{toast.message}</span>
      {#if toast.action}
        {@const action = toast.action}
        <button
          class="btn btn-ghost"
          onclick={() => {
            ui.dismiss(toast.id);
            action.run();
          }}
        >
          {action.label}
        </button>
      {:else if toast.detail}
        {@const detail = toast.detail}
        <button class="btn btn-ghost" onclick={() => actions.copyErrorDetails(detail)}>
          {i18n.t('errors.copyDetails')}
        </button>
      {/if}
      <button
        class="btn-icon sm"
        aria-label={i18n.t('transfers.close')}
        onclick={() => ui.dismiss(toast.id)}
      >
        <Icon icon={X} size="sm" />
      </button>
    </div>
  {/each}
</div>

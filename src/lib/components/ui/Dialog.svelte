<script lang="ts">
  import type { LucideIcon } from '@lucide/svelte';
  import { AlertDialog, Dialog } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    /** One line under the title: what the dialog is about. */
    sub?: string;
    icon?: LucideIcon;
    tone?: 'danger' | 'warn';
    size?: 'normal' | 'wide' | 'settings';
    /** Confirmations are announced as alerts and do not close on outside clicks. */
    alert?: boolean;
    /** No header: the content lays itself out and renders its own title. */
    bare?: boolean;
    onClose: () => void;
    /** The body (`dlg-body`) and the footer (`dlg-foot`). */
    children: Snippet;
  }

  let {
    title,
    sub,
    icon,
    tone,
    size = 'normal',
    alert = false,
    bare = false,
    onClose,
    children,
  }: Props = $props();

  // AlertDialog gives role="alertdialog" and ignores outside clicks; the markup is the same.
  const Ui = $derived(alert ? AlertDialog : Dialog);
</script>

<Ui.Root
  open
  onOpenChange={(open) => {
    if (!open) onClose();
  }}
>
  <Ui.Portal>
    <Ui.Overlay class="scrim" />
    <Ui.Content class="dialog {size === 'normal' ? '' : size}">
      {#if bare}
        <Ui.Title class="visually-hidden">{title}</Ui.Title>
      {:else}
        <div class="dlg-head">
          {#if icon}
            <Icon {icon} size="lg" class="dlg-ic {tone ? `is-${tone}` : ''}" />
          {/if}
          <div>
            <Ui.Title class="dlg-title">{title}</Ui.Title>
            {#if sub}<Ui.Description class="dlg-sub">{sub}</Ui.Description>{/if}
          </div>
        </div>
      {/if}
      {@render children()}
    </Ui.Content>
  </Ui.Portal>
</Ui.Root>

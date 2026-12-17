<script lang="ts">
  import { Dialog } from 'bits-ui';
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    description?: string;
    wide?: boolean;
    /** Confirmations are announced as alerts and do not close on outside clicks. */
    alert?: boolean;
    onClose: () => void;
    children: Snippet;
  }

  let { title, description, wide = false, alert = false, onClose, children }: Props = $props();
</script>

<Dialog.Root
  open
  onOpenChange={(open) => {
    if (!open) onClose();
  }}
>
  <Dialog.Portal>
    <Dialog.Overlay class="scrim" />
    <Dialog.Content
      class="dialog {wide ? 'wide' : ''}"
      role={alert ? 'alertdialog' : 'dialog'}
      interactOutsideBehavior={alert ? 'ignore' : 'close'}
    >
      <Dialog.Title class="dialog-title">{title}</Dialog.Title>
      {#if description}
        <Dialog.Description class="dialog-description">{description}</Dialog.Description>
      {/if}
      {@render children()}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

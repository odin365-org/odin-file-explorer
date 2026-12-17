<script lang="ts">
  import {
    command,
    formatKeys,
    keysFor,
    run,
    type CommandId,
    type Ctx,
  } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { isMac } from '#lib/utils/platform.ts';
  import Icon from './Icon.svelte';

  interface Props {
    id: CommandId;
    ctx?: Ctx;
  }

  let { id, ctx = {} }: Props = $props();

  const cmd = $derived(command(id));
  const label = $derived(i18n.t(cmd.label(ctx)));
  const keys = $derived(keysFor(cmd.keys, isMac));
  const title = $derived(keys ? `${label} (${formatKeys(keys, isMac)})` : label);
</script>

<button
  type="button"
  class="tool"
  aria-label={label}
  {title}
  disabled={!cmd.enabled(ctx)}
  data-command={id}
  onclick={() => run(cmd, ctx)}
>
  <Icon icon={cmd.icon} />
</button>

<style>
  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-md);
    height: var(--control-md);
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--fg-muted);
  }
  .tool:hover:not(:disabled) {
    background: var(--bg-hover);
    color: var(--fg);
  }
  .tool:active:not(:disabled) {
    background: var(--bg-active);
  }
  .tool:disabled {
    color: var(--fg-disabled);
  }
</style>

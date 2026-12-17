<script lang="ts">
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import { untrack } from 'svelte';
  import type { S3ConnectionInput, S3Provider } from '#lib/stores/connections.svelte.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Checkbox from '../ui/Checkbox.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import Select from '../ui/Select.svelte';
  import TextField from '../ui/TextField.svelte';

  let { id }: { id: string | null } = $props();

  // The dialog is re-created for another connection, so reading `id` once is intended.
  const existing = untrack(() => (id ? connections.byId(id) : undefined));
  const providers: S3Provider[] = ['aws', 'r2', 'wasabi', 'minio', 'other'];
  const pathStyleDefault: Record<S3Provider, boolean> = {
    aws: false,
    r2: false,
    wasabi: false,
    minio: true,
    other: true,
  };

  let provider = $state<S3Provider>(existing?.provider ?? 'aws');
  let name = $state(existing?.name ?? '');
  let endpoint = $state(existing?.endpoint ?? '');
  let region = $state(existing?.region ?? '');
  let bucket = $state(existing?.bucket ?? '');
  let root = $state(existing?.root ?? '');
  let accessKeyId = $state(existing?.accessKeyId ?? '');
  let secret = $state('');
  let pathStyle = $state(existing?.pathStyle ?? pathStyleDefault.aws);

  let testState = $state<'idle' | 'testing' | 'ok'>('idle');
  let error = $state<string | null>(null);
  let busy = $state(false);

  let previousProvider = untrack(() => provider);
  $effect(() => {
    if (provider !== previousProvider) {
      previousProvider = provider;
      pathStyle = pathStyleDefault[provider];
    }
  });

  const needsEndpoint = $derived(provider !== 'aws');
  const valid = $derived(
    name.trim() !== '' &&
      bucket.trim() !== '' &&
      accessKeyId.trim() !== '' &&
      (existing !== undefined || secret !== '') &&
      (!needsEndpoint || endpoint.trim() !== ''),
  );

  const optional = (v: string) => (v.trim() === '' ? null : v.trim());

  function input(): S3ConnectionInput {
    return {
      name: name.trim(),
      provider,
      endpoint: needsEndpoint ? optional(endpoint) : null,
      region: provider === 'r2' ? null : optional(region),
      bucket: bucket.trim(),
      root: optional(root),
      accessKeyId: accessKeyId.trim(),
      secretAccessKey: secret === '' ? null : secret,
      pathStyle,
    };
  }

  async function test() {
    testState = 'testing';
    error = null;
    try {
      await connections.test(input(), id);
      testState = 'ok';
    } catch (err) {
      testState = 'idle';
      error = ui.errorMessage(err);
    }
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    busy = true;
    error = null;
    try {
      const saved = await connections.save(input(), id);
      explorer.forgetSource(saved.id);
      ui.notify('toast.connectionSaved');
      ui.close();
      explorer.navigate({ source: { type: 's3', connectionId: saved.id }, path: '' });
    } catch (err) {
      error = ui.errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  wide
  title={i18n.t(id ? 'connection.editTitle' : 'connection.addTitle')}
  onClose={() => ui.close()}
>
  <form class="dialog-form" {onsubmit} oninput={() => (testState = 'idle')}>
    <div class="grid">
      <Select
        label={i18n.t('connection.provider')}
        bind:value={provider}
        options={providers.map((p) => ({ value: p, label: i18n.t(`connection.providers.${p}`) }))}
      />
      <TextField
        label={i18n.t('connection.name')}
        placeholder={i18n.t('connection.namePlaceholder')}
        bind:value={name}
        required
      />
      {#if needsEndpoint}
        <div class="full">
          <TextField
            label={i18n.t('connection.endpoint')}
            placeholder={provider === 'r2' ? i18n.t('connection.endpointHintR2') : 'https://'}
            type="url"
            bind:value={endpoint}
            required
          />
        </div>
      {/if}
      <TextField label={i18n.t('connection.bucket')} bind:value={bucket} required />
      {#if provider !== 'r2'}
        <TextField
          label={i18n.t('connection.region')}
          hint={i18n.t('connection.regionHint')}
          bind:value={region}
        />
      {/if}
      <div class="full">
        <TextField label={i18n.t('connection.root')} bind:value={root} />
      </div>
      <TextField label={i18n.t('connection.accessKeyId')} bind:value={accessKeyId} required />
      <TextField
        label={i18n.t('connection.secretAccessKey')}
        type="password"
        placeholder={existing ? i18n.t('connection.secretKeep') : ''}
        bind:value={secret}
        required={!existing}
      />
      {#if provider === 'minio' || provider === 'other'}
        <div class="full">
          <Checkbox
            label={i18n.t('connection.pathStyle')}
            hint={i18n.t('connection.pathStyleHint')}
            bind:checked={pathStyle}
          />
        </div>
      {/if}
    </div>

    <p class="note">{i18n.t('connection.keychainNote')}</p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}

    <div class="dialog-footer">
      <Button disabled={!valid || testState === 'testing'} onclick={test}>
        {i18n.t(testState === 'testing' ? 'connection.testing' : 'connection.test')}
      </Button>
      {#if testState === 'ok'}
        <span class="ok" role="status">
          <Icon icon={CircleCheck} size="sm" />
          {i18n.t('connection.testOk')}
        </span>
      {/if}
      <span class="spacer"></span>
      <Button onclick={() => ui.close()}>{i18n.t('connection.cancel')}</Button>
      <Button type="submit" variant="primary" disabled={!valid || busy}>
        {i18n.t('connection.save')}
      </Button>
    </div>
  </form>
</Dialog>

<style>
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3) var(--space-4);
  }
  .full {
    grid-column: 1 / -1;
  }
  .note {
    margin: 0;
    font-size: var(--text-xs);
    line-height: var(--lh-xs);
    color: var(--fg-subtle);
  }
  .error {
    margin: 0;
    color: var(--danger-fg);
  }
  .ok {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    color: var(--success-fg);
    font-size: var(--text-sm);
  }
</style>

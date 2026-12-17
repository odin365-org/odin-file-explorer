<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Cloud from '@lucide/svelte/icons/cloud';
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { tick, untrack } from 'svelte';
  import type { S3ConnectionInput, S3Provider } from '#lib/stores/connections.svelte.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { vaultName } from '#lib/stores/names.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Checkbox from '../ui/Checkbox.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import TextField from '../ui/TextField.svelte';

  let { id }: { id: string | null } = $props();

  // The dialog is re-created for another connection, so reading `id` once is intended.
  const existing = untrack(() => (id ? connections.byId(id) : undefined));
  const providers: S3Provider[] = ['aws', 'r2', 'minio', 'wasabi', 'other'];

  /** What each provider needs; placeholders show the expected shape. */
  const presets: Record<S3Provider, { endpoint: string; pathStyle: boolean }> = {
    aws: { endpoint: 'https://s3.{region}.amazonaws.com', pathStyle: false },
    r2: { endpoint: 'https://<ACCOUNT_ID>.r2.cloudflarestorage.com', pathStyle: false },
    wasabi: { endpoint: 'https://s3.<region>.wasabisys.com', pathStyle: false },
    minio: { endpoint: 'http://localhost:9000', pathStyle: true },
    other: { endpoint: 'https://s3.example.com', pathStyle: true },
  };

  let provider = $state<S3Provider>(existing?.provider ?? 'aws');
  let name = $state(existing?.name ?? '');
  let endpoint = $state(existing?.endpoint ?? '');
  let region = $state(existing?.region ?? '');
  let bucket = $state(existing?.bucket ?? '');
  let root = $state(existing?.root ?? '');
  let accessKeyId = $state(existing?.accessKeyId ?? '');
  let secret = $state('');
  let pathStyle = $state(existing?.pathStyle ?? presets.aws.pathStyle);
  let showSecret = $state(false);
  let advanced = $state(
    existing
      ? existing.pathStyle !== presets[existing.provider].pathStyle || !!existing.root
      : false,
  );
  /** Required fields show their message only after a save attempt. */
  let attempted = $state(false);

  type Test =
    | { state: 'idle' }
    | { state: 'busy' }
    | { state: 'ok'; ms: number }
    | { state: 'err'; message: string };
  let test = $state<Test>({ state: 'idle' });
  let error = $state<string | null>(null);
  let busy = $state(false);

  function pick(next: S3Provider) {
    if (next === provider) return;
    provider = next;
    pathStyle = presets[next].pathStyle;
    test = { state: 'idle' };
  }

  const needsEndpoint = $derived(provider !== 'aws');
  const missing = $derived({
    name: name.trim() === '',
    endpoint: needsEndpoint && endpoint.trim() === '',
    bucket: bucket.trim() === '',
    accessKeyId: accessKeyId.trim() === '',
    secret: existing === undefined && secret === '',
  });
  const valid = $derived(!Object.values(missing).some(Boolean));
  const required = (empty: boolean) => (attempted && empty ? i18n.t('connection.required') : null);

  const regionHint = $derived(
    provider === 'aws'
      ? i18n.t('connection.regionHintAws')
      : provider === 'r2'
        ? i18n.t('connection.regionHintR2')
        : i18n.t('connection.regionHint'),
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

  async function runTest() {
    if (!valid) {
      attempted = true;
      return;
    }
    test = { state: 'busy' };
    const started = performance.now();
    try {
      await connections.test(input(), id);
      test = { state: 'ok', ms: Math.round(performance.now() - started) };
    } catch (err) {
      test = { state: 'err', message: ui.errorMessage(err) };
    }
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    attempted = true;
    if (!valid) {
      // Take the user to the first field that still needs a value.
      await tick();
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (busy) return;
    busy = true;
    error = null;
    try {
      const saved = await connections.save(input(), id);
      explorer.forgetSource(saved.id);
      ui.notify('toast.connectionSaved', { name: saved.name }, { icon: 'ok' });
      const fromSettings = ui.dialog?.back !== undefined;
      ui.close();
      if (!fromSettings) {
        explorer.navigate({ source: { type: 's3', connectionId: saved.id }, path: '' });
      }
    } catch (err) {
      error = ui.errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  size="wide"
  title={i18n.t(id ? 'connection.editTitle' : 'connection.addTitle')}
  sub={i18n.t('connection.sub', { vault: vaultName() })}
  icon={Cloud}
  onClose={() => ui.close()}
>
  <form {onsubmit} oninput={() => (test = { state: 'idle' })} novalidate>
    <div class="dlg-body">
      <div class="field">
        <span class="label" id="provider-label">{i18n.t('connection.provider')}</span>
        <div class="prov" role="group" aria-labelledby="provider-label">
          {#each providers as p (p)}
            <button
              type="button"
              class="prov-btn"
              aria-pressed={provider === p}
              onclick={() => pick(p)}
            >
              {i18n.t(`connection.providers.${p}`)}
            </button>
          {/each}
        </div>
      </div>

      <div class="fgrid">
        <TextField
          class="span2"
          label={i18n.t('connection.name')}
          placeholder={i18n.t('connection.namePlaceholder')}
          bind:value={name}
          error={required(missing.name)}
        />
        <TextField
          class="span2"
          mono
          label={i18n.t('connection.endpoint')}
          placeholder={presets[provider].endpoint}
          type="url"
          disabled={!needsEndpoint}
          bind:value={endpoint}
          error={required(missing.endpoint)}
          hint={needsEndpoint ? undefined : i18n.t('connection.endpointAws')}
        />
        <TextField
          mono
          label={i18n.t('connection.accessKeyId')}
          bind:value={accessKeyId}
          error={required(missing.accessKeyId)}
        />
        <TextField
          mono
          label={i18n.t('connection.secretAccessKey')}
          bind:value={secret}
          error={required(missing.secret)}
        >
          {#snippet control({ id: inputId, class: inputClass, describedby, invalid })}
            <div class="pw">
              <input
                id={inputId}
                class={inputClass}
                type={showSecret ? 'text' : 'password'}
                placeholder={existing ? i18n.t('connection.secretKeep') : ''}
                aria-describedby={describedby}
                aria-invalid={invalid ? 'true' : undefined}
                autocomplete="off"
                spellcheck="false"
                bind:value={secret}
              />
              <button
                type="button"
                class="btn-icon"
                aria-label={i18n.t(showSecret ? 'connection.hideSecret' : 'connection.showSecret')}
                title={i18n.t(showSecret ? 'connection.hideSecret' : 'connection.showSecret')}
                onclick={() => (showSecret = !showSecret)}
              >
                <Icon icon={showSecret ? EyeOff : Eye} />
              </button>
            </div>
          {/snippet}
        </TextField>
        <TextField
          mono
          label={i18n.t('connection.region')}
          placeholder={provider === 'r2' ? 'auto' : i18n.t('connection.regionAuto')}
          disabled={provider === 'r2'}
          bind:value={region}
          hint={regionHint}
        />
        <TextField
          mono
          label={i18n.t('connection.bucket')}
          bind:value={bucket}
          error={required(missing.bucket)}
          hint={i18n.t('connection.bucketHint')}
        />
      </div>

      <button
        type="button"
        class="adv {advanced ? 'open' : ''}"
        aria-expanded={advanced}
        onclick={() => (advanced = !advanced)}
      >
        <Icon icon={ChevronRight} size="sm" />
        {i18n.t('connection.advanced')}
      </button>
      {#if advanced}
        <TextField
          mono
          label={i18n.t('connection.root')}
          bind:value={root}
          hint={i18n.t('connection.rootHint')}
        />
        <Checkbox
          label={i18n.t('connection.pathStyle')}
          hint={i18n.t('connection.pathStyleHint')}
          bind:checked={pathStyle}
        />
      {/if}

      <div class="note">
        <Icon icon={KeyRound} size="sm" />
        <span>{i18n.t('connection.vaultNote', { vault: vaultName() })}</span>
      </div>
      {#if error}<span class="err" role="alert">{error}</span>{/if}
    </div>

    <div class="dlg-foot">
      <div class="grow">
        <Button disabled={test.state === 'busy'} onclick={runTest}>
          {i18n.t('connection.test')}
        </Button>
        {#if test.state !== 'idle'}
          {@const t = test}
          <div class="test {t.state}" role="status">
            {#if t.state === 'busy'}
              <Icon icon={LoaderCircle} size="sm" class="spin" />
              <span>{i18n.t('connection.testing')}</span>
            {:else if t.state === 'ok'}
              <Icon icon={CircleCheck} size="sm" />
              <span>{i18n.t('connection.testOk', { ms: t.ms })}</span>
            {:else}
              <Icon icon={CircleAlert} size="sm" />
              <span title={t.message}>{t.message}</span>
            {/if}
          </div>
        {/if}
      </div>
      <Button large onclick={() => ui.close()}>{i18n.t('connection.cancel')}</Button>
      <Button large type="submit" variant="primary" disabled={busy}>
        {i18n.t('connection.save')}
      </Button>
    </div>
  </form>
</Dialog>

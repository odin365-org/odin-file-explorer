<script lang="ts">
  import { i18n, type LanguagePreference } from '#lib/i18n/index.svelte.ts';
  import {
    ACCENTS,
    settings,
    type Density,
    type ThemePreference,
  } from '#lib/stores/settings.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { updates } from '#lib/stores/updates.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Checkbox from '../ui/Checkbox.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Segmented from '../ui/Segmented.svelte';

  // Language names are shown in their own language.
  const languages = $derived<{ value: LanguagePreference; label: string }[]>([
    { value: 'system', label: i18n.t('settings.languageSystem') },
    { value: 'bs', label: 'Bosanski' },
    { value: 'en', label: 'English' },
  ]);
  const themes = $derived<{ value: ThemePreference; label: string }[]>([
    { value: 'system', label: i18n.t('settings.themeSystem') },
    { value: 'light', label: i18n.t('settings.themeLight') },
    { value: 'dark', label: i18n.t('settings.themeDark') },
  ]);
  const densities = $derived<{ value: Density; label: string }[]>([
    { value: 'standard', label: i18n.t('settings.densityStandard') },
    { value: 'compact', label: i18n.t('settings.densityCompact') },
  ]);

  async function check() {
    try {
      await updates.check();
    } catch (err) {
      ui.error(err);
    }
  }

  async function install() {
    try {
      await updates.install();
    } catch (err) {
      ui.error(err);
    }
  }
</script>

<Dialog wide title={i18n.t('settings.title')} onClose={() => ui.close()}>
  <section>
    <h3>{i18n.t('settings.general')}</h3>
    <div class="row">
      <span class="label">{i18n.t('settings.language')}</span>
      <Segmented
        label={i18n.t('settings.language')}
        options={languages}
        bind:value={settings.language}
      />
    </div>
    <Checkbox label={i18n.t('settings.showHidden')} bind:checked={settings.showHidden} />
  </section>

  <section>
    <h3>{i18n.t('settings.appearance')}</h3>
    <div class="row">
      <span class="label">{i18n.t('settings.theme')}</span>
      <Segmented label={i18n.t('settings.theme')} options={themes} bind:value={settings.theme} />
    </div>
    <div class="row">
      <span class="label" id="accent-label">{i18n.t('settings.accent')}</span>
      <div class="swatches" role="radiogroup" aria-labelledby="accent-label">
        {#each ACCENTS as accent (accent)}
          <button
            type="button"
            role="radio"
            class="swatch"
            data-accent={accent}
            aria-checked={settings.accent === accent}
            aria-label={i18n.t(`settings.accents.${accent}`)}
            title={i18n.t(`settings.accents.${accent}`)}
            onclick={() => (settings.accent = accent)}
          ></button>
        {/each}
      </div>
    </div>
    <div class="row">
      <span class="label">{i18n.t('settings.density')}</span>
      <Segmented
        label={i18n.t('settings.density')}
        options={densities}
        bind:value={settings.density}
      />
    </div>
  </section>

  <section>
    <h3>{i18n.t('settings.updates')}</h3>
    <div class="row">
      <span class="label">{i18n.t('settings.version', { version: updates.version || '–' })}</span>
      {#if updates.status === 'available' && updates.available}
        <Button variant="primary" onclick={install}>{i18n.t('settings.install')}</Button>
      {:else if updates.status === 'installing'}
        <span class="status">
          {i18n.t('settings.installing', { percent: Math.round(updates.progress * 100) })}
        </span>
      {:else}
        <Button disabled={updates.status === 'checking'} onclick={check}>
          {i18n.t(updates.status === 'checking' ? 'settings.checking' : 'settings.checkNow')}
        </Button>
      {/if}
    </div>
    {#if updates.status === 'current'}
      <p class="status">{i18n.t('settings.upToDate')}</p>
    {:else if updates.status === 'available' && updates.available}
      <p class="status">{i18n.t('settings.available', { version: updates.available.version })}</p>
    {/if}
  </section>

  <div class="dialog-footer">
    <Button variant="primary" onclick={() => ui.close()}>{i18n.t('settings.close')}</Button>
  </div>
</Dialog>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-bottom: var(--space-4);
    border-bottom: 1px solid var(--border);
  }
  h3 {
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--lh-sm);
    font-weight: var(--weight-semibold);
    color: var(--fg-muted);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  .status {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }
  .swatches {
    display: flex;
    gap: var(--space-2);
  }
  .swatch {
    width: var(--icon-lg);
    height: var(--icon-lg);
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-full);
    background: var(--accent);
  }
  .swatch[aria-checked='true'] {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>

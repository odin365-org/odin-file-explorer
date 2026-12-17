<script lang="ts">
  import Cloud from '@lucide/svelte/icons/cloud';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Download from '@lucide/svelte/icons/download';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Plus from '@lucide/svelte/icons/plus';
  import SlidersVertical from '@lucide/svelte/icons/sliders-vertical';
  import Sun from '@lucide/svelte/icons/sun';
  import X from '@lucide/svelte/icons/x';
  import type { LucideIcon } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { i18n, type LanguagePreference, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { providerLabel, vaultName } from '#lib/stores/names.svelte.ts';
  import { settings, type Density, type ThemePreference } from '#lib/stores/settings.svelte.ts';
  import { ui, type SettingsTab } from '#lib/stores/ui.svelte.ts';
  import { updates } from '#lib/stores/updates.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Checkbox from '../ui/Checkbox.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import Segmented from '../ui/Segmented.svelte';

  let { tab = 'general' }: { tab?: SettingsTab } = $props();

  const tabs: { id: SettingsTab; label: MessageKey; icon: LucideIcon }[] = [
    { id: 'general', label: 'settings.general', icon: SlidersVertical },
    { id: 'appearance', label: 'settings.appearance', icon: Sun },
    { id: 'connections', label: 'settings.connections', icon: Cloud },
    { id: 'updates', label: 'settings.updates', icon: Download },
  ];
  // The dialog opens on the tab it was asked for; switching tabs is local.
  let current = $state<SettingsTab>(untrack(() => tab));
  const currentLabel = $derived(tabs.find((t) => t.id === current)!.label);
  /** Dialogs opened from here come back to this tab. */
  const back = $derived({ kind: 'settings', tab: current } as const);

  // Language names are shown in their own language.
  const languages = $derived<{ value: LanguagePreference; label: string }[]>([
    { value: 'system', label: i18n.t('settings.languageSystem') },
    { value: 'bs', label: 'Bosanski' },
    { value: 'en', label: 'English' },
  ]);
  const densities = $derived<{ value: Density; label: string }[]>([
    { value: 'compact', label: i18n.t('settings.densityCompact') },
    { value: 'standard', label: i18n.t('settings.densityStandard') },
  ]);
  const themes: { value: ThemePreference; label: MessageKey }[] = [
    { value: 'system', label: 'settings.themeSystem' },
    { value: 'light', label: 'settings.themeLight' },
    { value: 'dark', label: 'settings.themeDark' },
  ];

  function endpointOf(c: (typeof connections.list)[number]): string {
    return c.endpoint ?? `s3.${c.region ?? 'us-east-1'}.amazonaws.com`;
  }

  async function check() {
    try {
      await updates.check();
      if (updates.available) ui.open({ kind: 'update', back });
    } catch (err) {
      ui.error(err);
    }
  }
</script>

{#snippet lightThumb()}
  <span class="th-side" style:background="#ececee"></span>
  <span class="th-main">
    <span class="th-line" style:background="#d6d6da" style:width="70%"></span>
    <span class="th-line" style:background="#e6e6e9"></span>
    <span class="th-line" style:background="#e6e6e9" style:width="80%"></span>
  </span>
{/snippet}
{#snippet darkThumb(side: boolean)}
  {#if side}<span class="th-side" style:background="#2a2a2d"></span>{/if}
  <span class="th-main">
    <span class="th-line" style:background="#48484d" style:width="70%"></span>
    <span class="th-line" style:background="#343438"></span>
    <span class="th-line" style:background="#343438" style:width="80%"></span>
  </span>
{/snippet}

<Dialog bare size="settings" title={i18n.t('settings.title')} onClose={() => ui.close()}>
  <div class="set-wrap">
    <nav class="set-nav" aria-label={i18n.t('settings.title')}>
      <div class="menu-h" aria-hidden="true">{i18n.t('settings.title')}</div>
      {#each tabs as t (t.id)}
        <button
          class="side-item"
          class:is-active={current === t.id}
          aria-current={current === t.id ? 'page' : undefined}
          onclick={() => (current = t.id)}
        >
          <Icon icon={t.icon} />
          <span class="side-label">{i18n.t(t.label)}</span>
        </button>
      {/each}
    </nav>

    <div class="set-main">
      <div class="set-top">
        <h2>{i18n.t(currentLabel)}</h2>
        <button
          class="btn-icon"
          aria-label={i18n.t('settings.close')}
          title={i18n.t('settings.close')}
          onclick={() => ui.close()}
        >
          <Icon icon={X} />
        </button>
      </div>

      {#if current === 'general'}
        <div class="set-row">
          <div class="set-label">{i18n.t('settings.language')}</div>
          <div class="set-ctl">
            <Segmented
              label={i18n.t('settings.language')}
              options={languages}
              bind:value={settings.language}
            />
            <span class="hint">
              {i18n.t('settings.languageHint', {
                language: i18n.t(`settings.languageNames.${i18n.system}`),
              })}
            </span>
          </div>
        </div>
        <div class="set-row">
          <div class="set-label">{i18n.t('settings.hiddenFiles')}</div>
          <div class="set-ctl">
            <Checkbox label={i18n.t('settings.showHidden')} bind:checked={settings.showHidden} />
          </div>
        </div>
        <div class="set-row last">
          <div class="set-label">{i18n.t('settings.deleteRule')}</div>
          <div class="set-ctl"><span class="hint">{i18n.t('settings.deleteRuleText')}</span></div>
        </div>
      {:else if current === 'appearance'}
        <div class="set-row">
          <div class="set-label">{i18n.t('settings.theme')}</div>
          <div class="set-ctl">
            <div class="theme-cards" role="group" aria-label={i18n.t('settings.theme')}>
              {#each themes as theme (theme.value)}
                <button
                  class="theme-card"
                  aria-pressed={settings.theme === theme.value}
                  onclick={() => (settings.theme = theme.value)}
                >
                  {#if theme.value === 'system'}
                    <span class="thumb">
                      <span class="thumb-half" style:background="#ffffff">
                        {@render lightThumb()}
                      </span>
                      <span class="thumb-half" style:background="#1e1e20">
                        {@render darkThumb(false)}
                      </span>
                    </span>
                  {:else if theme.value === 'light'}
                    <span class="thumb" style:background="#ffffff">{@render lightThumb()}</span>
                  {:else}
                    <span class="thumb" style:background="#1e1e20">{@render darkThumb(true)}</span>
                  {/if}
                  {i18n.t(theme.label)}
                </button>
              {/each}
            </div>
          </div>
        </div>
        <div class="set-row">
          <div class="set-label">{i18n.t('settings.accent')}</div>
          <div class="set-ctl">
            <div class="acc-row">
              <span class="acc-sw"></span>
              <span>{i18n.t('settings.accentFollows')}</span>
            </div>
            <span class="hint">{i18n.t('settings.accentHint')}</span>
          </div>
        </div>
        <div class="set-row last">
          <div class="set-label">{i18n.t('settings.density')}</div>
          <div class="set-ctl">
            <Segmented
              label={i18n.t('settings.density')}
              options={densities}
              bind:value={settings.density}
            />
          </div>
        </div>
      {:else if current === 'connections'}
        {#if connections.list.length > 0}
          <div class="conn-list">
            {#each connections.list as c, index (c.id)}
              <div class="conn-row" class:last={index === connections.list.length - 1}>
                <Icon icon={Cloud} />
                <div class="conn-main">
                  <span>{c.name}</span>
                  <span class="hint">{providerLabel(c.provider)} · {endpointOf(c)}</span>
                </div>
                <Button onclick={() => ui.open({ kind: 'connection', id: c.id, back })}>
                  {i18n.t('settings.edit')}
                </Button>
                <Button
                  variant="ghost"
                  onclick={() =>
                    ui.open({ kind: 'confirmRemoveConnection', id: c.id, name: c.name, back })}
                >
                  {i18n.t('settings.remove')}
                </Button>
              </div>
            {/each}
          </div>
        {:else}
          <p class="hint">{i18n.t('settings.noConnections')}</p>
        {/if}
        <div>
          <Button onclick={() => ui.open({ kind: 'connection', id: null, back })}>
            <Icon icon={Plus} size="sm" />
            {i18n.t('commands.conn.add')}
          </Button>
        </div>
        <div class="note">
          <Icon icon={KeyRound} size="sm" />
          <span>{i18n.t('connection.vaultNote', { vault: vaultName() })}</span>
        </div>
      {:else}
        <div class="set-row">
          <div class="set-label">{i18n.t('settings.version')}</div>
          <div class="set-ctl">
            <span>{i18n.t('app.name')} {updates.version}</span>
            <div class="acc-row">
              <Button disabled={updates.status === 'checking'} onclick={check}>
                {i18n.t('settings.checkNow')}
              </Button>
              {#if updates.status === 'checking'}
                <span class="test busy">
                  <Icon icon={LoaderCircle} size="sm" class="spin" />
                  <span>{i18n.t('settings.checking')}</span>
                </span>
              {:else if updates.status === 'current'}
                <span class="test ok">
                  <Icon icon={CircleCheck} size="sm" />
                  <span>{i18n.t('settings.upToDate')}</span>
                </span>
              {:else if updates.available}
                <span class="test ok">
                  <Icon icon={Download} size="sm" />
                  <span>
                    {i18n.t('settings.available', { version: updates.available.version })}
                  </span>
                </span>
              {/if}
            </div>
            {#if updates.checkedAt !== null}
              <span class="hint">
                {i18n.t('settings.lastCheck', { time: i18n.date(updates.checkedAt) })}
              </span>
            {/if}
          </div>
        </div>
        <div class="set-row last">
          <div class="set-label">{i18n.t('settings.autoCheckLabel')}</div>
          <div class="set-ctl">
            <Checkbox label={i18n.t('settings.autoCheck')} bind:checked={settings.autoUpdate} />
            <span class="hint">{i18n.t('settings.updatesHint')}</span>
          </div>
        </div>
      {/if}
    </div>
  </div>
</Dialog>

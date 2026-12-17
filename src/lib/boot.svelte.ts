/**
 * App start-up and the effects that tie stores to the window. Called once from the root layout.
 */
import { fs, system } from '#lib/api/index.ts';
import { actions } from '#lib/commands/index.ts';
import { i18n } from '#lib/i18n/index.svelte.ts';
import { connections } from '#lib/stores/connections.svelte.ts';
import { explorer } from '#lib/stores/explorer.svelte.ts';
import { folderName } from '#lib/stores/names.svelte.ts';
import { places } from '#lib/stores/places.svelte.ts';
import { settings } from '#lib/stores/settings.svelte.ts';
import { transfers } from '#lib/stores/transfers.svelte.ts';
import { ui } from '#lib/stores/ui.svelte.ts';
import { updates } from '#lib/stores/updates.svelte.ts';
import { parentOf } from '#lib/utils/paths.ts';
import { onMount } from 'svelte';

/** Files being dragged over the window from the OS, or null. */
class DropState {
  paths = $state.raw<string[] | null>(null);
}
export const drop = new DropState();

function systemDark(): boolean {
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export function boot(): void {
  settings.persist();

  // Appearance on the root element; tokens.css does the rest.
  let dark = $state(systemDark());
  onMount(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const listener = () => (dark = media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  });
  $effect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme === 'system' ? (dark ? 'dark' : 'light') : settings.theme;
    // The accent always follows the OS (docs/DESIGN.md); tokens.css falls back to blue.
    root.dataset.accent = 'system';
    root.dataset.density = settings.density;
  });

  // Language: follows the OS unless the user picked one.
  let systemLocale = $state<string | null>(null);
  $effect(() => i18n.apply(settings.language, systemLocale));

  // Window title: the folder name, like native file managers.
  $effect(() => {
    const location = explorer.location;
    if (!location) return;
    system.setWindowTitle(folderName(location)).catch(() => {});
  });

  onMount(() => {
    let disposed = false;
    const cleanups: (() => void)[] = [];

    cleanups.push(
      transfers.onFinished((info) => {
        const dir = parentOf(info.target);
        if (dir) explorer.refreshIfShowing(dir);
        if (transfers.takeOpenRequest(info.id) && info.state.status === 'done') {
          fs.openLocal(info.target.path).catch((e) => ui.error(e));
        }
      }),
    );

    void (async () => {
      systemLocale = await system.systemLocale().catch(() => navigator.language);
      await Promise.all([
        places.load().catch((e) => ui.error(e)),
        connections.load().catch((e) => ui.error(e)),
        transfers.init().catch((e) => ui.error(e)),
        updates.loadVersion().catch(() => {}),
      ]);
      if (disposed) return;
      actions.goHome();
      requestAnimationFrame(() => system.showWindow().catch(() => {}));
      // Quiet: offline or rate-limited checks at launch are not worth an error.
      if (settings.autoUpdate) {
        void updates
          .check()
          .then((update) => {
            if (update && !ui.dialog) ui.dialog = { kind: 'update' };
          })
          .catch(() => {});
      }

      const unlisten = await system.onFileDrag((event) => {
        if (event.type === 'enter') drop.paths = event.paths;
        else if (event.type === 'leave') drop.paths = null;
        else if (event.type === 'drop') {
          drop.paths = null;
          void actions.bringIn(event.paths).catch((e) => ui.error(e));
        }
      });
      if (disposed) unlisten();
      else cleanups.push(unlisten);
    })();

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
    };
  });
}

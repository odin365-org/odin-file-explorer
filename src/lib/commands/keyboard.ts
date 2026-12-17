import { ui } from '#lib/stores/ui.svelte.ts';
import { isMac } from '#lib/utils/platform.ts';
import { commands, run } from './registry';
import { keysFor, matches } from './shortcuts';

function isEditable(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'radio', 'submit', 'reset'].includes(el.type);
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * The window's key handler: the only place shortcuts are handled.
 *
 * - While a dialog, menu or the palette is open, that layer owns the keyboard.
 * - In text fields, only shortcuts marked `allowInInput` work (Mod+K, Mod+F, ...).
 * - Keys without a modifier (Enter, Delete, Backspace) only act when the file list
 *   (or nothing in particular) has focus, so Enter on a button still presses the button.
 */
export function handleKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing || event.repeat || ui.layerOpen) return;
  const target = event.target instanceof Element ? event.target : null;
  const editable = isEditable(target);
  const plain = !event.metaKey && !event.ctrlKey && !event.altKey && !/^F\d{1,2}$/.test(event.key);
  const inScope =
    !target || target === document.body || target.closest('[data-shortcut-scope]') !== null;

  for (const cmd of commands) {
    const specs = [keysFor(cmd.keys, isMac), keysFor(cmd.altKeys, isMac)];
    if (!specs.some((spec) => spec && matches(event, spec, isMac))) continue;
    if (editable && !cmd.allowInInput) return;
    if (plain && !inScope) return;
    event.preventDefault();
    void run(cmd);
    return;
  }
}

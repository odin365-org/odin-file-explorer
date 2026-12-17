/**
 * Keyboard shortcuts as plain strings, e.g. "Mod+Shift+N", "Alt+ArrowLeft", "F5".
 * "Mod" is Command on macOS and Ctrl elsewhere.
 */
export interface Keys {
  mac: string;
  pc: string;
}

interface Chord {
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
}

/** Physical keys for punctuation, so shortcuts also work on non-US layouts (e.g. Bosnian). */
const CODES: Record<string, string> = {
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '.': 'Period',
  ',': 'Comma',
  '/': 'Slash',
};

const chordCache = new Map<string, Chord>();

function parse(spec: string): Chord {
  let chord = chordCache.get(spec);
  if (chord) return chord;
  const parts = spec.split('+');
  // "Mod+Shift++" is not used; the last part is always the key.
  const key = parts.pop() ?? '';
  chord = {
    mod: parts.includes('Mod'),
    ctrl: parts.includes('Ctrl'),
    alt: parts.includes('Alt'),
    shift: parts.includes('Shift'),
    key,
  };
  chordCache.set(spec, chord);
  return chord;
}

export function keysFor(keys: Keys | undefined, mac: boolean): string | undefined {
  if (!keys) return undefined;
  return (mac ? keys.mac : keys.pc) || undefined;
}

function keyMatches(event: KeyboardEvent, key: string): boolean {
  if (key.length === 1 && /[a-z]/i.test(key)) {
    // Letters follow the active layout; fall back to the physical key for non-Latin layouts.
    const k = event.key.toLowerCase();
    return (
      k === key.toLowerCase() || (!/^[a-z]$/.test(k) && event.code === `Key${key.toUpperCase()}`)
    );
  }
  if (key === 'Space') return event.key === ' ';
  if (key in CODES) return event.key === key || event.code === CODES[key];
  return event.key === key;
}

/** Does this key event trigger the shortcut? */
export function matches(event: KeyboardEvent, spec: string, mac: boolean): boolean {
  const c = parse(spec);
  const wantMeta = mac && c.mod;
  const wantCtrl = mac ? c.ctrl : c.mod || c.ctrl;
  return (
    event.metaKey === wantMeta &&
    event.ctrlKey === wantCtrl &&
    event.altKey === c.alt &&
    event.shiftKey === c.shift &&
    keyMatches(event, c.key)
  );
}

const MAC_KEYS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Enter: '↩',
  Backspace: '⌫',
  Delete: '⌦',
  Escape: '⎋',
  Space: '␣',
};

const PC_KEYS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
};

/** Human-readable form: "⇧⌘N" on macOS, "Ctrl+Shift+N" elsewhere. */
export function formatKeys(spec: string, mac: boolean): string {
  const c = parse(spec);
  const key = c.key.length === 1 ? c.key.toUpperCase() : c.key;
  if (mac) {
    return (
      (c.ctrl ? '⌃' : '') +
      (c.alt ? '⌥' : '') +
      (c.shift ? '⇧' : '') +
      (c.mod ? '⌘' : '') +
      (MAC_KEYS[key] ?? key)
    );
  }
  const parts: string[] = [];
  if (c.mod || c.ctrl) parts.push('Ctrl');
  if (c.alt) parts.push('Alt');
  if (c.shift) parts.push('Shift');
  parts.push(PC_KEYS[key] ?? key);
  return parts.join('+');
}

import { describe, expect, it } from 'vitest';
import { formatKeys, matches } from './shortcuts';

function key(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', init);
}

describe('shortcuts', () => {
  it('formats for each platform', () => {
    expect(formatKeys('Mod+Shift+N', true)).toBe('⇧⌘N');
    expect(formatKeys('Mod+Shift+N', false)).toBe('Ctrl+Shift+N');
    expect(formatKeys('Alt+ArrowLeft', false)).toBe('Alt+←');
    expect(formatKeys('Mod+Backspace', true)).toBe('⌘⌫');
    expect(formatKeys('F5', false)).toBe('F5');
    expect(formatKeys('Space', true)).toBe('␣');
    expect(formatKeys('Space', false)).toBe('Space');
  });

  it('matches the space bar without modifiers', () => {
    expect(matches(key({ key: ' ', code: 'Space' }), 'Space', true)).toBe(true);
    expect(matches(key({ key: ' ', shiftKey: true }), 'Space', false)).toBe(false);
    expect(matches(key({ key: 's' }), 'Space', false)).toBe(false);
  });

  it('maps Mod to Command on macOS and Ctrl elsewhere', () => {
    expect(matches(key({ key: 'k', metaKey: true }), 'Mod+K', true)).toBe(true);
    expect(matches(key({ key: 'k', ctrlKey: true }), 'Mod+K', true)).toBe(false);
    expect(matches(key({ key: 'k', ctrlKey: true }), 'Mod+K', false)).toBe(true);
    expect(matches(key({ key: 'k', metaKey: true }), 'Mod+K', false)).toBe(false);
  });

  it('requires the exact modifiers', () => {
    expect(matches(key({ key: 'N', ctrlKey: true, shiftKey: true }), 'Mod+Shift+N', false)).toBe(
      true,
    );
    expect(matches(key({ key: 'n', ctrlKey: true }), 'Mod+Shift+N', false)).toBe(false);
  });

  it('uses the physical key for punctuation and non-Latin layouts', () => {
    // Shift+. produces ">" on US layouts; the physical key still matches.
    expect(
      matches(
        key({ key: '>', code: 'Period', metaKey: true, shiftKey: true }),
        'Mod+Shift+.',
        true,
      ),
    ).toBe(true);
    // Cyrillic layout: the letter differs, the key position matches.
    expect(matches(key({ key: 'л', code: 'KeyK', ctrlKey: true }), 'Mod+K', false)).toBe(true);
    // Latin layouts follow the printed letter (QWERTZ: Z and Y swap).
    expect(matches(key({ key: 'z', code: 'KeyY', ctrlKey: true }), 'Mod+Y', false)).toBe(false);
  });
});

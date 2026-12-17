/** True on macOS. Decides shortcut keys and how they are shown. */
export const isMac: boolean =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** The desktop OS family, for wording that names system features (Keychain, Trash, ...). */
export const platform: 'mac' | 'windows' | 'linux' = isMac
  ? 'mac'
  : typeof navigator !== 'undefined' && /Win/.test(navigator.platform || navigator.userAgent)
    ? 'windows'
    : 'linux';

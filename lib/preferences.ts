export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

export const APPEARANCE_KEY = 'ledger:theme';

export const isAppearance = (value: string | null): value is Appearance =>
  !!value && (APPEARANCES as readonly string[]).includes(value);

export const applyPreferences = (appearance: Appearance): void => {
  const root = document.documentElement;
  if (appearance === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', appearance);
  }
};

// localStorage.setItem doesn't fire a `storage` event in the tab that wrote
// it, so useSyncExternalStore subscribers (below) need an explicit nudge to
// re-read the snapshot after a same-tab write.
const PREFERENCES_EVENT = 'ledger:preferences-changed';

export const savePreferences = (appearance: Appearance): void => {
  try {
    localStorage.setItem(APPEARANCE_KEY, appearance);
    window.dispatchEvent(new Event(PREFERENCES_EVENT));
  } catch {
    // localStorage unavailable — preference just won't persist across visits.
  }
};

export const subscribeToPreferences = (callback: () => void): (() => void) => {
  window.addEventListener(PREFERENCES_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(PREFERENCES_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
};

export const getAppearanceSnapshot = (): Appearance => {
  const value = localStorage.getItem(APPEARANCE_KEY);
  return isAppearance(value) ? value : 'system';
};

export const getAppearanceServerSnapshot = (): Appearance => 'system';

// Device-local workspace preference. Light remains the default.
export const WORKSPACE_THEME_KEY = 'vin-matrix:workspace-theme';

export function readTheme(storage) {
  try {
    return (storage ?? globalThis.localStorage).getItem(WORKSPACE_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function nextTheme(current) {
  return current === 'dark' ? 'light' : 'dark';
}

export function storeTheme(theme, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(WORKSPACE_THEME_KEY, theme === 'dark' ? 'dark' : 'light');
  } catch {
    // Private browsing or disabled storage must not break the switch.
  }
}

// Small choices remembered on the phone. The app works the same when storage is
// not available; it just starts with the defaults next time.

type Setting = 'language' | 'sound' | 'speak-answers' | 'best-score';

export function loadSetting(name: Setting): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function saveSetting(name: Setting, value: string): void {
  try {
    localStorage.setItem(name, value);
  } catch {
    // see above
  }
}

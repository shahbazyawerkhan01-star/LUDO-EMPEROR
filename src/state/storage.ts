/**
 * Safe wrapper around global `localStorage` that degrades gracefully in SSR,
 * headless test environments, or restricted storage contexts without throwing.
 */
export interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): boolean;
  removeItem(key: string): boolean;
}

function getLocalStorageRef(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted browser / iframe context
  }
  return null;
}

export const safeStorage: SafeStorage = {
  getItem(key: string): string | null {
    const store = getLocalStorageRef();
    if (!store) return null;
    try {
      return store.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): boolean {
    const store = getLocalStorageRef();
    if (!store) return false;
    try {
      store.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  removeItem(key: string): boolean {
    const store = getLocalStorageRef();
    if (!store) return false;
    try {
      store.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
};

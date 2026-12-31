import { kv } from './storage';

/** Web has no keychain; the browser's storage is the best available. */
export const secure = {
  get: (key: string) => kv.get(key),
  set: (key: string, value: string) => kv.set(key, value),
  remove: async (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage blocked: nothing to remove.
    }
  },
};

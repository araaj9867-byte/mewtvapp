import { useSyncExternalStore } from 'react';
import { kv } from './storage';

/** A small persisted value (device storage) that screens can subscribe to. */
export function createStore<T>(key: string, initial: T) {
  let value: T = initial;
  try {
    const raw = kv.get(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      // Objects merge over the defaults so new settings get a value.
      value = Array.isArray(initial) ? parsed : ({ ...(initial as object), ...(parsed as object) } as T);
    }
  } catch {
    value = initial;
  }
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  return {
    get: () => value,
    subscribe,
    set(next: T) {
      value = next;
      try {
        kv.set(key, JSON.stringify(next));
      } catch {
        // Storage full or unavailable: keep the in-memory value.
      }
      listeners.forEach((l) => l());
    },
    use: () => useSyncExternalStore(subscribe, () => value, () => value),
  };
}

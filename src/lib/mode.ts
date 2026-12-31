import { useSyncExternalStore } from 'react';
import { kv } from './storage';

export type AppMode = 'movies' | 'anime';

const KEY = 'mewtv:app_mode';
let current: AppMode = (() => {
  try {
    const v = kv.get(KEY);
    return v === 'anime' ? 'anime' : 'movies';
  } catch {
    return 'movies';
  }
})();

const listeners = new Set<() => void>();

export function getAppMode(): AppMode {
  return current;
}

export function setAppMode(next: AppMode) {
  if (next === current) return;
  current = next;
  try {
    kv.set(KEY, next);
  } catch {}
  listeners.forEach((l) => l());
}

export function useAppMode(): AppMode {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current,
  );
}

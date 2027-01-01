import { useSyncExternalStore } from 'react';

/** A value that changes many times a second. Only what reads it draws again, not the whole screen. */
export function createSignal<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

export type Signal<T> = ReturnType<typeof createSignal<T>>;

const NEVER = () => () => {};

/** Draws again only when `select` gives something else (return text or a number). With `on` false it stops following. */
export function useSignal<T, R extends string | number>(signal: Signal<T>, select: (v: T) => R, on = true): R {
  const read = () => select(signal.get());
  return useSyncExternalStore(on ? signal.subscribe : NEVER, read, read);
}

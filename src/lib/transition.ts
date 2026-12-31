import type { HostInstance } from 'react-native';
import type { MediaItem } from './types';

/**
 * Card → detail "hero" animation. When a card is tapped we remember where its
 * artwork was on screen; the detail page flies the same image from there into
 * its own poster/banner spot. Also keeps the tapped card's data so the detail
 * page can draw its top half instantly while the full details load.
 */
export type Rect = { x: number; y: number; width: number; height: number };
export type HeroKind = 'poster' | 'banner';
export type Hero = { key: string; uri: string; rect: Rect; kind: HeroKind; at: number };

let pending: Hero | null = null;
const previews = new Map<string, MediaItem>();

export const rememberPreview = (key: string, item: MediaItem) => {
  previews.set(key, item);
  if (previews.size > 80) previews.delete(previews.keys().next().value as string);
};
export const getPreview = (key: string) => previews.get(key);

/** Measure `node` and remember it as the start of the flight, then call `go`. */
export function launchHero(node: HostInstance | null, key: string, uri: string | null | undefined, kind: HeroKind, go: () => void) {
  if (!node || !uri) return go();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    go();
  };
  // Never let a slow measure hold up navigation.
  const timer = setTimeout(finish, 120);
  node.measureInWindow((x, y, width, height) => {
    clearTimeout(timer);
    if (width > 0 && height > 0) pending = { key, uri, rect: { x, y, width, height }, kind, at: Date.now() };
    finish();
  });
}

/** The detail page takes the pending flight once (only if it is fresh and for this title). */
export function takeHero(key: string): Hero | null {
  const p = pending;
  pending = null;
  return p && p.key === key && Date.now() - p.at < 2000 ? p : null;
}

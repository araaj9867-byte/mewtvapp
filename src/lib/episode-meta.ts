import { useQuery } from '@tanstack/react-query';
import { sequelOf, streamingEpisodes } from './anilist';
import type { EpisodeItem } from './types';

/**
 * Fills in what the MewTV server didn't send for an episode. The server sends
 * no real titles or synopses at all ("Show Episode 3"), and for titles it has
 * no AniList id for, its episode images are often missing (404). So:
 *
 *   1. ani.zip (TVDB / TMDB data), looked up by AniList id, or by TMDB id when
 *      the title has no AniList id;
 *   2. AniList's streaming-episode list for titles and thumbnails.
 *
 * Episodes are matched by their number and also by their absolute number,
 * because the server sometimes numbers a sequel's later episodes from the
 * start of the series (Black Clover S2 sends 1–9, then 176, 177).
 */
type Meta = { name?: string; overview?: string; airDate?: string; still?: string; runtime?: number };

type AniZipEpisode = {
  title?: Record<string, string | null | undefined>;
  overview?: string | null;
  summary?: string | null;
  airDate?: string | null;
  airdate?: string | null;
  image?: string | null;
  runtime?: number | null;
  length?: number | null;
  episode?: string | number | null;
  absoluteEpisodeNumber?: string | number | null;
};

/** Which title to look up: its AniList id, or its TMDB id when there is none. */
export type MetaSource = {
  anilistId?: number | null;
  tmdbId?: string | number | null;
  /** Highest episode number the server lists; when it runs past this AniList entry, the sequel is read too. */
  lastEpisode?: number;
};

const clean = (t?: string | null) => (t ?? '').replace(/\s+/g, ' ').trim();

/** "Episode 3", "Attack on Titan Episode 3" or nothing: no real title. */
export const isGenericName = (name?: string | null) => !clean(name) || /(^|\s)episode\s*\d+$/i.test(clean(name));

type Found = { meta: Map<number, Meta>; absolute: Map<number, Meta> };

async function fromAniZip(query: string): Promise<Found & { anilistId?: number }> {
  const res = await fetch(`https://api.ani.zip/mappings?${query}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`ani.zip ${res.status}`);
  const json = (await res.json()) as { episodes?: Record<string, AniZipEpisode>; mappings?: { anilist_id?: number | null } };
  const meta = new Map<number, Meta>();
  const absolute = new Map<number, Meta>();
  for (const [key, ep] of Object.entries(json.episodes ?? {})) {
    if (!/^\d+$/.test(key)) continue; // skip specials ("S1", …)
    const t = ep.title ?? {};
    const m: Meta = {
      name: clean(t.en || t['x-jat'] || t.ja) || undefined,
      overview: clean(ep.overview || ep.summary) || undefined,
      airDate: ep.airDate || ep.airdate || undefined,
      still: ep.image || undefined,
      runtime: ep.runtime || ep.length || undefined,
    };
    meta.set(Number(key), m);
    const abs = Number(ep.absoluteEpisodeNumber);
    if (abs && abs !== Number(key)) absolute.set(abs, m);
  }
  return { meta, absolute, anilistId: json.mappings?.anilist_id ?? undefined };
}

async function fromAniList(anilistId: number): Promise<Map<number, Meta>> {
  const out = new Map<number, Meta>();
  for (const ep of await streamingEpisodes(anilistId)) {
    const m = clean(ep.title).match(/^episode\s*(\d+)\s*[-–:]\s*(.+)$/i);
    if (m) out.set(Number(m[1]), { name: m[2], still: ep.thumbnail || undefined });
  }
  return out;
}

async function forAniList(alId: number): Promise<Found> {
  const [z, al] = await Promise.allSettled([fromAniZip(`anilist_id=${alId}`), fromAniList(alId)]);
  const zip = z.status === 'fulfilled' ? z.value : { meta: new Map<number, Meta>(), absolute: new Map<number, Meta>() };
  return { meta: merge(zip.meta, al.status === 'fulfilled' ? al.value : new Map()), absolute: zip.absolute };
}

/**
 * The server sometimes joins two AniList entries into one season (JoJo Stone
 * Ocean: "1–26" across two parts). Follow SEQUEL links (up to 3) and number
 * their episodes on from where this entry ends.
 */
async function withSequels(meta: Map<number, Meta>, alId: number, lastEpisode: number) {
  let id = alId;
  for (let hop = 0; hop < 3; hop++) {
    const end = Math.max(0, ...meta.keys());
    if (!end || end >= lastEpisode) break;
    const next = await sequelOf(id).catch(() => null);
    if (!next) break;
    const part = (await forAniList(next)).meta;
    if (!part.size) break;
    for (const [n, m] of part) if (!meta.has(end + n)) meta.set(end + n, m);
    id = next;
  }
  return meta;
}

/** Absolute numbers (Black Clover S2 "176") only fill what is still empty. */
function withAbsolute(meta: Map<number, Meta>, absolute: Map<number, Meta>) {
  for (const [n, m] of absolute) if (!meta.has(n)) meta.set(n, m);
  return meta;
}

async function loadMeta({ anilistId, tmdbId, lastEpisode = 0 }: MetaSource): Promise<Map<number, Meta>> {
  if (anilistId) {
    const found = await forAniList(anilistId);
    return withAbsolute(await withSequels(found.meta, anilistId, lastEpisode), found.absolute);
  }
  // No AniList id: ask ani.zip by TMDB id; it also tells us the AniList id.
  let found: Found = { meta: new Map(), absolute: new Map() };
  let alId: number | undefined;
  try {
    const z = await fromAniZip(`themoviedb_id=${tmdbId}`);
    found = z;
    alId = z.anilistId;
  } catch {
    // fall through with what we have
  }
  if (!alId) return withAbsolute(found.meta, found.absolute);
  const al = await fromAniList(alId).catch(() => new Map<number, Meta>());
  return withAbsolute(await withSequels(merge(found.meta, al), alId, lastEpisode), found.absolute);
}

/** ani.zip first; AniList fills titles and thumbnails it lacks. */
function merge(a: Map<number, Meta>, b: Map<number, Meta>) {
  for (const [n, m] of b) {
    const cur = a.get(n);
    a.set(n, { ...m, ...cur, name: cur?.name || m.name, still: cur?.still || m.still });
  }
  return a;
}

const numericId = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v)) ? String(v) : null);

/** Episode details from ani.zip / AniList for one title, cached for a day. */
export function useEpisodeMeta(source: MetaSource | null | undefined, enabled = true) {
  const anilistId = source?.anilistId || null;
  const tmdbId = anilistId ? null : numericId(source?.tmdbId);
  const lastEpisode = source?.lastEpisode ?? 0;
  return useQuery({
    queryKey: ['episode-meta', anilistId ? `al:${anilistId}` : `tmdb:${tmdbId}`, lastEpisode],
    queryFn: () => loadMeta({ anilistId, tmdbId, lastEpisode }),
    enabled: enabled && !!(anilistId || tmdbId),
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}

/** Highest regular episode number (ignores the odd absolute-numbered one). */
export const lastNumber = (eps: { episodeNumber: number }[]) => {
  const nums = eps.map((e) => e.episodeNumber).sort((a, b) => a - b);
  // A stray absolute number (1–9, then 176) shouldn't count as the end.
  return nums.length ? (nums[nums.length - 1] > nums.length * 3 ? nums.length : nums[nums.length - 1]) : 0;
};

/** Copies missing titles, synopses, dates, stills and runtimes onto the episodes. */
export function fillEpisodes(episodes: EpisodeItem[], meta: Map<number, Meta> | undefined): EpisodeItem[] {
  if (!meta?.size) return episodes;
  return episodes.map((ep) => {
    const m = meta.get(ep.episodeNumber);
    if (!m) return ep;
    return {
      ...ep,
      name: isGenericName(ep.name) && m.name ? m.name : ep.name,
      overview: clean(ep.overview) ? ep.overview : (m.overview ?? ''),
      airDate: ep.airDate || m.airDate || null,
      // Our own /cdn/episode/ images are guesses that often 404; a real still wins.
      stillUrl: (isGuessedStill(ep.stillUrl) ? m.still || ep.stillUrl : ep.stillUrl || m.still) || null,
      duration: ep.duration || (m.runtime ? `${m.runtime}m` : undefined),
    };
  });
}

const isGuessedStill = (url?: string | null) => !!url && url.includes('/cdn/episode/');

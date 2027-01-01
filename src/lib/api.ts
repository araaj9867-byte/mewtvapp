import { getAppMode } from './mode';
import { fetchDetail, fetchHome, fetchSeason, searchTmdb } from './tmdb';
import type { AppVersion, ContentType, DetailResponse, HomeData, MediaItem, SearchResponse, SeasonItem } from './types';

export const EMBED_BASE = (process.env.EXPO_PUBLIC_EMBED_URL || 'https://goembed.site').replace(/\/$/, '');
export const ANIME_API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://mewtv.cc').replace(/\/$/, '');
export const API_BASE = EMBED_BASE;

export const absolute = (url: string) => {
  if (url.startsWith('http')) return url;
  const base = getAppMode() === 'anime' ? ANIME_API_BASE : EMBED_BASE;
  return `${base}${url}`;
};

async function animeGet<T>(path: string, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${ANIME_API_BASE}${path}`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  home: (): Promise<HomeData> => (getAppMode() === 'anime' ? animeGet<HomeData>('/api/app/home') : fetchHome()),
  detail: (slug: string, fallbackId?: string): Promise<DetailResponse> =>
    getAppMode() === 'anime' && !/^(movie|tv)[_-]\d+$/i.test(slug)
      ? animeGet<DetailResponse>(
          `/api/app/detail/${encodeURIComponent(slug)}${fallbackId && fallbackId !== slug ? `?id=${encodeURIComponent(fallbackId)}` : ''}`,
        )
      : fetchDetail(slug, fallbackId),
  season: (id: string, n: number): Promise<SeasonItem> =>
    getAppMode() === 'anime'
      ? animeGet<SeasonItem>(`/api/metadata/tv/${encodeURIComponent(id)}/season/${n}`)
      : fetchSeason(id, n),
  search: (q: string, genre?: string, page = 1): Promise<SearchResponse> => {
    if (getAppMode() === 'anime') {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (genre) p.set('genre', genre);
      if (page > 1) p.set('page', String(page));
      return animeGet<SearchResponse>(`/api/metadata/search?${p.toString()}`);
    }
    return searchTmdb(q, genre, page);
  },
  version: async (): Promise<AppVersion> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${EMBED_BASE}/app/version.json?t=${Date.now()}`, {
        signal: ctrl.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error(`Version check failed (${res.status})`);
      return (await res.json()) as AppVersion;
    } finally {
      clearTimeout(timer);
    }
  },
  directStreams: async (type: ContentType, id: string, season = 1, episode = 1) => {
    const qs = new URLSearchParams({ type, id, s: String(season), ep: String(episode) });
    const res = await fetch(`${EMBED_BASE}/api/app/stream?${qs.toString()}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Stream fetch failed (${res.status})`);
    return (await res.json()) as {
      streams: Array<{
        url: string;
        type: 'mp4' | 'hls';
        quality: string;
        language: string;
        headers?: Record<string, string>;
        speedTag?: string;
        downloadUrl?: string;
      }>;
      captions: Array<{ label: string; lang: string; url: string }>;
    };
  },
};

/** Route helpers so every card opens the same screens. */
export const detailKey = (item: Pick<MediaItem, 'slug' | 'id' | 'contentType'>) =>
  item.slug || (getAppMode() === 'anime' ? item.id : `${item.contentType || 'movie'}-${item.id}`);

export function formatLabel(item: Pick<MediaItem, 'format' | 'contentType'>) {
  return (item.format || (item.contentType === 'movie' ? 'MOVIE' : 'TV')).replace('_', ' ').toUpperCase();
}

/** Player URL: GoEmbed in movies mode, Anixo/VidCloud in anime mode. */
export function embedUrl(opts: {
  mode?: 'movies' | 'anime';
  contentType?: ContentType;
  tmdbId?: string | number;
  anilistId?: string | number;
  season?: number;
  episode?: number;
  server?: 'anixo' | 'vidcloud';
  malId?: string | number | null;
  track?: 'sub' | 'dub';
  autoSkip?: boolean;
  autoNext?: boolean;
}) {
  const mode = opts.mode || getAppMode();
  const next = opts.autoNext === false ? 0 : 1;
  if (mode === 'anime') {
    const host = opts.server === 'anixo' ? 'https://anixo.buzz' : 'https://vidcloud.sbs';
    const skip = opts.autoSkip === false ? 0 : 1;
    const ep = Math.max(1, opts.episode || 1);
    const id = opts.anilistId ?? opts.tmdbId;
    if (!opts.anilistId && opts.malId) {
      return `${host}/embed/mal/${opts.malId}/${ep}?track=${opts.track || 'sub'}&autoSkip=${skip}&autoPlay=1&autoNext=${next}`;
    }
    return `${host}/embed/ani/${id}/${ep}?track=${opts.track || 'sub'}&autoSkip=${skip}&autoPlay=1&autoNext=${next}`;
  }
  if (opts.contentType === 'tv') {
    const s = Math.max(1, opts.season || 1);
    const e = Math.max(1, opts.episode || 1);
    return `${EMBED_BASE}/tv/${opts.tmdbId}/${s}/${e}?autoNext=${next}`;
  }
  return `${EMBED_BASE}/movie/${opts.tmdbId}`;
}

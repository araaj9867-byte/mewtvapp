import { useSyncExternalStore } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { api } from './api';
import { createStore } from './store';
import type { EpisodeItem, MediaDetail } from './types';

export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'completed' | 'failed';

export interface DownloadItem {
  id: string;
  mediaId: string;
  slug: string;
  contentType: 'movie' | 'tv';
  title: string;
  episodeTitle?: string;
  seasonNum: number;
  episodeNum: number;
  posterUrl?: string | null;
  stillUrl?: string | null;
  quality?: string;
  language?: string;
  url?: string;
  headers?: Record<string, string>;
  localUri?: string;
  bytesWritten: number;
  totalBytes: number;
  progress: number;
  status: DownloadStatus;
  error?: string;
  createdAt: number;
  resumeData?: string;
}

const MAX_CONCURRENT = 2;

const initialItems = (): DownloadItem[] => [];
const store = createStore<DownloadItem[]>('mewtv:downloads:v1', initialItems());

// Normalize any orphaned "downloading" entries from a previous app session to "paused"
{
  const current = store.get();
  if (current.some((d) => d.status === 'downloading')) {
    store.set(current.map((d) => (d.status === 'downloading' ? { ...d, status: 'paused' } : d)));
  }
}

const activeTasks = new Map<string, FileSystem.DownloadResumable>();
const lastProgressAt = new Map<string, number>();

export function downloadIdFor(contentType: 'movie' | 'tv', mediaId: string, seasonNum = 1, episodeNum = 1): string {
  return contentType === 'movie' ? `movie:${mediaId}` : `tv:${mediaId}:s${seasonNum}:e${episodeNum}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  return `${mb.toFixed(1)} MB`;
}

function updateItem(id: string, patch: Partial<DownloadItem>) {
  const list = store.get();
  const idx = list.findIndex((d) => d.id === id);
  if (idx === -1) return;
  const next = list.slice();
  next[idx] = { ...next[idx], ...patch };
  store.set(next);
}

function upsertItem(item: DownloadItem) {
  const list = store.get();
  const idx = list.findIndex((d) => d.id === item.id);
  if (idx === -1) {
    store.set([item, ...list]);
  } else {
    const next = list.slice();
    next[idx] = item;
    store.set(next);
  }
}

function qScore(q?: string): number {
  return Number(q?.match(/(\d{3,4})/)?.[1] || 0);
}

function pickBestDownloadStream<T extends { url: string; type: 'mp4' | 'hls'; quality: string; language: string; speedTag?: string; downloadUrl?: string; headers?: Record<string, string> }>(
  streams: T[],
  preferredLang?: string,
  preferredQuality?: string
): T | undefined {
  if (!streams.length) return undefined;
  const mp4s = streams.filter((s) => s.type === 'mp4' && s.speedTag !== 'Slow');
  const pool = mp4s.length ? mp4s : streams;
  const langPool = preferredLang
    ? pool.filter((s) => s.language.toLowerCase() === preferredLang.toLowerCase())
    : [];
  const basePool = langPool.length ? langPool : pool;
  if (preferredQuality) {
    const exactQ = basePool.find((s) => s.quality.toLowerCase() === preferredQuality.toLowerCase());
    if (exactQ) return exactQ;
  }
  return [...basePool].sort((a, b) => qScore(b.quality) - qScore(a.quality))[0];
}

async function ensureDir(): Promise<string> {
  const base = FileSystem.documentDirectory;
  if (!base) throw new Error('Device storage unavailable');
  const dir = `${base}downloads/`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function runDownload(id: string) {
  if (Platform.OS === 'web') {
    updateItem(id, { status: 'failed', error: 'Offline downloads are only supported on mobile devices.' });
    pumpQueue();
    return;
  }

  let item = store.get().find((d) => d.id === id);
  if (!item || item.status !== 'downloading') {
    pumpQueue();
    return;
  }

  try {
    // Resolve direct MP4 stream if not yet resolved
    if (!item.url) {
      const res = await api.directStreams(item.contentType, item.mediaId, item.seasonNum, item.episodeNum);
      const chosen = pickBestDownloadStream(res.streams, item.language, item.quality);
      if (!chosen?.url) {
        updateItem(id, { status: 'failed', error: 'No downloadable stream found' });
        pumpQueue();
        return;
      }
      // Check if user paused or cancelled while resolving
      item = store.get().find((d) => d.id === id);
      if (!item || item.status !== 'downloading') {
        pumpQueue();
        return;
      }
      updateItem(id, {
        url: chosen.url,
        headers: chosen.headers,
        quality: chosen.quality,
        language: chosen.language,
      });
      item = store.get().find((d) => d.id === id)!;
    }

    const dir = await ensureDir();
    const safeName = `${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`;
    const dest = `${dir}${safeName}`;

    const resumable = FileSystem.createDownloadResumable(
      item.url!,
      dest,
      item.headers ? { headers: item.headers } : {},
      (dp) => {
        const now = Date.now();
        const prev = lastProgressAt.get(id) ?? 0;
        const total = dp.totalBytesExpectedToWrite > 0 ? dp.totalBytesExpectedToWrite : 0;
        const progress = total > 0 ? Math.min(1, dp.totalBytesWritten / total) : 0;
        if (now - prev >= 280 || progress >= 0.999) {
          lastProgressAt.set(id, now);
          updateItem(id, {
            bytesWritten: dp.totalBytesWritten,
            totalBytes: total,
            progress,
          });
        }
      },
      item.resumeData
    );

    activeTasks.set(id, resumable);
    const result = item.resumeData ? await resumable.resumeAsync() : await resumable.downloadAsync();
    activeTasks.delete(id);
    lastProgressAt.delete(id);

    const latest = store.get().find((d) => d.id === id);
    if (!latest || latest.status === 'paused') {
      pumpQueue();
      return;
    }

    if (result?.uri) {
      const info = await FileSystem.getInfoAsync(result.uri);
      const size = info.exists && 'size' in info && typeof info.size === 'number' ? info.size : latest.totalBytes || latest.bytesWritten;
      updateItem(id, {
        status: 'completed',
        progress: 1,
        localUri: result.uri,
        bytesWritten: size,
        totalBytes: size,
        resumeData: undefined,
        error: undefined,
      });
    } else {
      updateItem(id, { status: 'failed', error: 'Download interrupted' });
    }
  } catch (err) {
    activeTasks.delete(id);
    lastProgressAt.delete(id);
    const latest = store.get().find((d) => d.id === id);
    if (latest && latest.status !== 'paused') {
      updateItem(id, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Download failed',
      });
    }
  } finally {
    pumpQueue();
  }
}

export function pumpQueue() {
  const list = store.get();
  const running = list.filter((d) => d.status === 'downloading').length;
  if (running >= MAX_CONCURRENT) return;
  const slots = MAX_CONCURRENT - running;
  // Oldest queued first so batch episodes download in episode order
  const queued = list.filter((d) => d.status === 'queued').sort((a, b) => a.createdAt - b.createdAt);
  for (const next of queued.slice(0, slots)) {
    updateItem(next.id, { status: 'downloading', error: undefined });
    void runDownload(next.id);
  }
}

export function enqueueDownload(input: {
  mediaId: string;
  slug: string;
  contentType: 'movie' | 'tv';
  title: string;
  episodeTitle?: string;
  seasonNum?: number;
  episodeNum?: number;
  posterUrl?: string | null;
  stillUrl?: string | null;
  quality?: string;
  language?: string;
  url?: string;
  headers?: Record<string, string>;
}) {
  const sNum = input.seasonNum ?? 1;
  const eNum = input.episodeNum ?? 1;
  const id = downloadIdFor(input.contentType, input.mediaId, sNum, eNum);
  const existing = store.get().find((d) => d.id === id);
  if (existing && (existing.status === 'downloading' || existing.status === 'queued' || existing.status === 'completed')) {
    return id;
  }
  upsertItem({
    id,
    mediaId: input.mediaId,
    slug: input.slug,
    contentType: input.contentType,
    title: input.title,
    episodeTitle: input.episodeTitle,
    seasonNum: sNum,
    episodeNum: eNum,
    posterUrl: input.posterUrl,
    stillUrl: input.stillUrl,
    quality: input.quality,
    language: input.language,
    url: input.url,
    headers: input.headers,
    bytesWritten: 0,
    totalBytes: 0,
    progress: 0,
    status: 'queued',
    createdAt: Date.now(),
  });
  pumpQueue();
  return id;
}

export function enqueueBatchEpisodes(
  media: Pick<MediaDetail, 'id' | 'slug' | 'title' | 'posterUrl'>,
  episodes: EpisodeItem[],
  prefs?: { language?: string; quality?: string }
) {
  const now = Date.now();
  const list = store.get();
  const existingIds = new Set(list.filter((d) => d.status !== 'failed').map((d) => d.id));
  const toAdd: DownloadItem[] = [];
  episodes.forEach((ep, idx) => {
    const id = downloadIdFor('tv', media.id, ep.seasonNumber, ep.episodeNumber);
    if (existingIds.has(id)) return;
    toAdd.push({
      id,
      mediaId: media.id,
      slug: media.slug || media.id,
      contentType: 'tv',
      title: media.title,
      episodeTitle: ep.name,
      seasonNum: ep.seasonNumber,
      episodeNum: ep.episodeNumber,
      posterUrl: media.posterUrl,
      stillUrl: ep.stillUrl,
      language: prefs?.language,
      quality: prefs?.quality,
      bytesWritten: 0,
      totalBytes: 0,
      progress: 0,
      status: 'queued',
      createdAt: now + idx,
    });
  });
  if (toAdd.length) {
    // Remove any failed versions of those IDs before adding fresh queued items
    const addIds = new Set(toAdd.map((x) => x.id));
    store.set([...toAdd, ...list.filter((d) => !addIds.has(d.id))]);
    pumpQueue();
  }
  return toAdd.length;
}

export async function pauseDownload(id: string) {
  const task = activeTasks.get(id);
  updateItem(id, { status: 'paused' });
  if (task) {
    try {
      const snap = await task.pauseAsync();
      updateItem(id, { resumeData: snap.resumeData });
    } catch {
      // ignore pause errors
    }
    activeTasks.delete(id);
  }
  pumpQueue();
}

export function resumeDownload(id: string) {
  const item = store.get().find((d) => d.id === id);
  if (!item || item.status === 'completed' || item.status === 'downloading') return;
  updateItem(id, { status: 'queued', error: undefined });
  pumpQueue();
}

export async function removeDownload(id: string) {
  const task = activeTasks.get(id);
  if (task) {
    try {
      await task.cancelAsync();
    } catch {
      // ignore
    }
    activeTasks.delete(id);
  }
  const item = store.get().find((d) => d.id === id);
  if (item?.localUri && Platform.OS !== 'web') {
    try {
      await FileSystem.deleteAsync(item.localUri, { idempotent: true });
    } catch {
      // ignore
    }
  }
  store.set(store.get().filter((d) => d.id !== id));
  pumpQueue();
}

export function useDownloads() {
  return store.use();
}

export function useDownloadItem(id: string): DownloadItem | undefined {
  const get = () => store.get().find((d) => d.id === id);
  return useSyncExternalStore(store.subscribe, get, get);
}

export function getCompletedDownload(mediaId: string, seasonNum = 1, episodeNum = 1): DownloadItem | undefined {
  const list = store.get();
  return list.find(
    (d) =>
      d.mediaId === mediaId &&
      d.seasonNum === seasonNum &&
      d.episodeNum === episodeNum &&
      d.status === 'completed' &&
      !!d.localUri
  );
}

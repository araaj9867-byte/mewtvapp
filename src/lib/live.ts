import * as Crypto from 'expo-crypto';
import { EMBED_BASE } from './api';

export interface LiveTeam {
  name: string;
  score: string;
  avatar: string | null;
  abbr: string;
}

export interface LiveStreamOption {
  label: string;
  url: string;
  type: 'hls' | 'mp4';
}

export interface LiveMatch {
  id: string;
  sport: string;
  league: string;
  status: 'live' | 'upcoming' | 'ended';
  timeDesc: string;
  startTime: number;
  team1: LiveTeam;
  team2: LiveTeam;
  streams: LiveStreamOption[];
  webUrl: string;
}

function normalizeMatches(rawList: any[]): LiveMatch[] {
  return rawList.map((m) => {
    const streams: LiveStreamOption[] = [];
    const addUrl = (label: string, url?: string) => {
      if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
      if (streams.some((s) => s.url === url)) return;
      streams.push({ label, url, type: url.includes('.m3u8') ? 'hls' : 'mp4' });
    };

    addUrl('Main Live', m.playPath);
    if (Array.isArray(m.playSource)) {
      m.playSource.forEach((ps: any, i: number) => addUrl(ps?.name || ps?.title || `Server ${i + 1}`, ps?.url || ps?.playUrl));
    }
    if (Array.isArray(m.liveLines)) {
      m.liveLines.forEach((ll: any, i: number) => addUrl(ll?.name || ll?.label || `Line ${i + 1}`, ll?.url || ll?.playUrl));
    }
    if (Array.isArray(m.replay)) {
      m.replay.forEach((rp: any, i: number) => addUrl(rp?.title || `Replay ${i + 1}`, rp?.url || rp?.playUrl));
    }
    if (Array.isArray(m.highlights)) {
      m.highlights.forEach((hl: any, i: number) => addUrl(hl?.title || `Highlight ${i + 1}`, hl?.url || hl?.playUrl));
    }

    const rawStatus = String(m.status || '');
    const status =
      rawStatus === 'InProgress' || rawStatus === 'Live' || m.statusLive === 1
        ? 'live'
        : rawStatus === 'MatchNotStart'
          ? 'upcoming'
          : 'ended';

    return {
      id: String(m.id),
      sport: String(m.type || 'sports').toLowerCase(),
      league: String(m.league || ''),
      status,
      timeDesc: String(m.timeDesc || ''),
      startTime: Number(m.startTime || 0),
      team1: {
        name: m.team1?.name || 'Team 1',
        score: String(m.team1?.score ?? ''),
        avatar: m.team1?.avatar || null,
        abbr: m.team1?.abbreviation || '',
      },
      team2: {
        name: m.team2?.name || 'Team 2',
        score: String(m.team2?.score ?? ''),
        avatar: m.team2?.avatar || null,
        abbr: m.team2?.abbreviation || '',
      },
      streams,
      webUrl: `https://sportsnow.top/live/detail?id=${encodeURIComponent(String(m.id))}&sportType=${encodeURIComponent(String(m.type || 'cricket'))}`,
    };
  });
}

async function fetchDirectFromSportApi(sport: string): Promise<LiveMatch[]> {
  const nowSec = Math.floor(Date.now() / 1000);
  const rev = String(nowSec).split('').reverse().join('');
  const md5 = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, rev);
  const qs = new URLSearchParams({ perPage: '50' });
  if (sport && sport !== 'all') qs.set('sportType', sport);

  const res = await fetch(`https://h5-sport-api.aoneroom.com/wefeed-h5api-bff/live/match-list-v5?${qs.toString()}`, {
    headers: {
      Accept: 'application/json',
      Referer: 'https://sportsnow.top/',
      Origin: 'https://sportsnow.top',
      'X-Client-Info': JSON.stringify({ timezone: 'UTC' }),
      'X-Request-Lang': 'en',
      'X-Client-Token': `${nowSec},${md5}`,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return normalizeMatches(json?.data?.list || []);
}

export async function fetchLiveMatches(sport = 'all'): Promise<LiveMatch[]> {
  try {
    const qs = sport && sport !== 'all' ? `?sport=${encodeURIComponent(sport)}` : '';
    const res = await fetch(`${EMBED_BASE}/api/live/matches${qs}`);
    if (res.ok) {
      const data = (await res.json()) as { matches?: LiveMatch[] };
      if (data.matches) return data.matches;
    }
  } catch {
    // Fall back to direct sports API on mobile
  }
  return fetchDirectFromSportApi(sport);
}

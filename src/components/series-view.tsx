import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchSeriesTop, SERIES_CHIPS, seriesFeed } from '@/lib/tmdb-themes';
import type { MediaItem } from '@/lib/types';
import { EndlessFeed, ForYou, openTheme, type Look } from './endless-feed';
import { Hero } from './hero';
import { Rail } from './rails';

const LOOKS: Look[] = ['mosaic', 'poster', 'landscape', 'feature', 'poster', 'list', 'landscape'];

/** The Series tab. */
export function SeriesView() {
  const top = useQuery({ queryKey: ['series-top'], queryFn: fetchSeriesTop, staleTime: 30 * 60_000 });
  const shown = useMemo(() => (top.data ? [...top.data.top10, ...top.data.fresh, ...(top.data.hero as MediaItem[])] : []), [top.data]);
  return (
    <EndlessFeed feed={seriesFeed} chips={SERIES_CHIPS} looks={LOOKS} top={top} shown={shown} word={{ one: 'series', many: 'series' }}>
      <Hero slides={top.data?.hero ?? []} compact />
      <ForYou kind="series" />
      <Rail title="Top 10 this week" items={top.data?.top10 ?? []} layout="ranked" />
      <Rail title="New episodes this week" items={top.data?.fresh ?? []} layout="landscape" sameType onMore={() => openTheme({ kind: 'series', key: 'airing' })} />
    </EndlessFeed>
  );
}

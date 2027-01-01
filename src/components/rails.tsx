import { memo } from 'react';
import { FlatList, View } from 'react-native';
import type { MediaItem } from '@/lib/types';
import { layout as grid } from '@/theme';
import { SectionHeading } from './bits';
import { LANDSCAPE_W, LandscapeCard, POSTER_W, PosterCard, RankedCard } from './cards';

const Gap = () => <View style={{ width: grid.gap }} />;
const pad = { paddingHorizontal: grid.gutter };

/** Section heading + horizontal row of poster, landscape or ranked cards. */
export const Rail = memo(function Rail({
  title,
  subtitle,
  badge,
  items,
  layout = 'poster',
  onMore,
  sameType,
  flush,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  items: MediaItem[];
  layout?: 'poster' | 'landscape' | 'ranked';
  onMore?: () => void;
  sameType?: boolean;
  /** The page already leaves space above. */
  flush?: boolean;
}) {
  if (!items.length) return null;
  const step = (layout === 'landscape' ? LANDSCAPE_W : POSTER_W) + grid.gap;
  return (
    <View style={!flush && { marginTop: grid.section }}>
      <SectionHeading title={title} subtitle={subtitle} badge={badge} onMore={onMore} />
      <FlatList
        data={items}
        keyExtractor={(it, i) => `${it.id}-${i}`}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={pad}
        ItemSeparatorComponent={Gap}
        // Ranked cards differ in width (the number), the others don't.
        getItemLayout={layout === 'ranked' ? undefined : (_, index) => ({ length: step, offset: grid.gutter + step * index, index })}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={3}
        renderItem={({ item, index }) =>
          layout === 'ranked' ? (
            <RankedCard item={item} rank={index + 1} />
          ) : layout === 'landscape' ? (
            <LandscapeCard item={item} sameType={sameType} />
          ) : (
            <PosterCard item={item} sameType={sameType} />
          )
        }
      />
    </View>
  );
});

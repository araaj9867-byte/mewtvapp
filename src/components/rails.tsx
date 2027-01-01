import { FlatList, Platform, View } from 'react-native';
import type { MediaItem } from '@/lib/types';
import { layout as grid } from '@/theme';
import { SectionHeading } from './bits';
import { LandscapeCard, PosterCard, RankedCard } from './cards';

const Gap = () => <View style={{ width: grid.gap }} />;
const pad = { paddingHorizontal: grid.gutter };

/** Section heading + horizontal row of poster, landscape or ranked cards. */
export function Rail({
  title,
  subtitle,
  badge,
  items,
  layout = 'poster',
  onMore,
  sameType,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  items: MediaItem[];
  layout?: 'poster' | 'landscape' | 'ranked';
  onMore?: () => void;
  sameType?: boolean;
}) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: grid.section }}>
      <SectionHeading title={title} subtitle={subtitle} badge={badge} onMore={onMore} />
      <FlatList
        data={items}
        keyExtractor={(it, i) => `${it.id}-${i}`}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={pad}
        ItemSeparatorComponent={Gap}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={3}
        removeClippedSubviews={Platform.OS === 'android'}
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
}

import { FlatList, Platform, View } from 'react-native';
import type { MediaItem } from '@/lib/types';
import { SectionHeading } from './bits';
import { LandscapeCard, PosterCard, RankedCard } from './cards';

const Gap = () => <View style={{ width: 12 }} />;
const pad = { paddingHorizontal: 16 };

/** Section heading + horizontal row of poster, landscape or ranked cards. */
export function Rail({
  title,
  subtitle,
  badge,
  items,
  layout = 'poster',
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  items: MediaItem[];
  layout?: 'poster' | 'landscape' | 'ranked';
}) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 28 }}>
      <SectionHeading title={title} subtitle={subtitle} badge={badge} />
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
            <LandscapeCard item={item} />
          ) : (
            <PosterCard item={item} />
          )
        }
      />
    </View>
  );
}

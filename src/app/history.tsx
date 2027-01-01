import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmAction } from '@/lib/confirm';
import { clearHistory, useHistory } from '@/lib/history';
import { colors } from '@/theme';
import { AppHeader } from '@/components/app-header';
import { ContinueRow } from '@/components/continue-row';
import { EmptyState } from '@/components/states';

/** Everything you started watching on this phone, newest first. */
export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const history = useHistory();

  const confirmClear = () => confirmAction('Clear watch history?', 'Continue Watching will be empty on this phone.', 'Clear', clearHistory);

  return (
    <View style={s.root}>
      <AppHeader back title="Watch history" />
      <FlatList
        data={history}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 12 }}
        ListHeaderComponent={
          history.length ? (
            <View style={s.top}>
              <Text style={s.count}>
                {history.length} {history.length === 1 ? 'title' : 'titles'}
              </Text>
              <Pressable onPress={confirmClear} hitSlop={8} accessibilityRole="button">
                <Text style={s.clear}>Clear all</Text>
              </Pressable>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon={['clock.arrow.circlepath', 'history']}
            title="Nothing watched yet"
            body="Episodes you play show up here so you can pick up where you left off."
            action="Find something to watch"
            onAction={() => router.navigate('/explore')}
          />
        }
        renderItem={({ item }) => <ContinueRow entry={item} />}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  count: { fontSize: 13, color: colors.muted },
  clear: { fontSize: 13, fontWeight: '700', color: '#f87171' },
});

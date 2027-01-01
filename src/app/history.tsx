import { StyleSheet, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { HistoryTab } from '@/components/library-lists';
import { useAccount } from '@/lib/auth';
import { colors } from '@/theme';

/** The Library's History list as its own page, opened from the account page. */
export default function HistoryScreen() {
  const account = useAccount();
  return (
    <View style={s.root}>
      <AppHeader back title="Watch history" />
      <HistoryTab frame={{}} accountName={account?.provider === 'google' ? 'your MewTV account' : undefined} />
    </View>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg } });

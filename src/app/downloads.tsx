import { StyleSheet, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { DownloadsTab } from '@/components/library-lists';
import { colors } from '@/theme';

/** The Library's Downloads list as its own page, opened from a title's download button. */
export default function DownloadsScreen() {
  return (
    <View style={s.root}>
      <AppHeader back title="Downloads" />
      <DownloadsTab frame={{}} />
    </View>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg } });

import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

const ALLOWED = /^https:\/\/([a-z0-9-]+\.)*(goembed\.site|anixo\.buzz|vidcloud\.sbs)(\/|$)/i;

/**
 * The website's embed player inside a WebView. Navigation away from the
 * embed hosts (ad redirects / pop-unders) is blocked.
 */
export function Player({ uri }: { uri: string }) {
  const referer = /goembed\.site/i.test(uri) ? 'https://goembed.site/' : 'https://mewtv.cc/';
  return (
    <View style={StyleSheet.absoluteFill}>
      <WebView
        key={uri}
        source={{ uri, headers: { Referer: referer } }}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(req) => !req.isTopFrame || ALLOWED.test(req.url) || req.url === 'about:blank'}
        originWhitelist={['https://*']}
      />
    </View>
  );
}

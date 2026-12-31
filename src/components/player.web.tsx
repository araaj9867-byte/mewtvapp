import { createElement } from 'react';
import { StyleSheet, View } from 'react-native';

/** Web preview: a plain iframe, filling the 16:9 container edge to edge. */
export function Player({ uri }: { uri: string }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      {createElement('iframe', {
        key: uri,
        src: uri,
        allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture',
        allowFullScreen: true,
        referrerPolicy: 'origin',
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          border: 0,
          background: '#000',
        },
      })}
    </View>
  );
}

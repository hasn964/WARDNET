// Small shared pieces of the brand look
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, fonts } from './theme';
import { C } from './styles';
import { Text } from './text';

/** Flat neon fill for the primary button (the button style supplies the background; kept as a no-op for call sites). */
export function AccentFill() { return null; }

/** Press Start 2P "WARDNET" wordmark in neon green (the only place the pixel font is used). */
export function Wordmark({ children, size = 15, style }) {
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
      <Text style={{ color: C.accent, fontFamily: fonts.pixel, fontSize: size, letterSpacing: 1, lineHeight: size * 1.4 }}>{String(children).toUpperCase()}</Text>
    </View>
  );
}

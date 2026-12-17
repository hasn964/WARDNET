// Small shared pieces of the brand look
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts, gradients } from './theme';
import { C } from './styles';
import { Text } from './text';

/** Cyan gradient that fills its (overflow:hidden, rounded) parent: the primary-button background. */
export function AccentFill() {
  return <LinearGradient pointerEvents="none" colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}

/** Large lowercase title ending in a small magenta square dot, e.g. "wardnet." */
export function Wordmark({ children, size = 44, style }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' }, style]}>
      <Text style={{ color: C.text, fontFamily: fonts.heading, fontSize: size, letterSpacing: -2, lineHeight: size * 1.1 }}>{String(children).toLowerCase()}</Text>
      <View style={{ width: size * 0.16, height: size * 0.16, marginLeft: size * 0.05, marginBottom: size * 0.2, backgroundColor: colors.magenta }} />
    </View>
  );
}

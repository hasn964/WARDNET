// Text and TextInput that follow the user's text-size setting and use the brand fonts (Space Grotesk / JetBrains Mono)
import React, { createContext, forwardRef, useContext } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import { usePrefs } from './prefs';
import { fonts } from './theme';

const BASE_SIZE = 14;
const InsideText = createContext(false);

// Custom fonts have one file per weight, so fontWeight is translated into a family and then dropped.
function brandFont(flat) {
  if (flat.fontFamily) return { fontWeight: 'normal' }; // explicit family (e.g. mono) wins
  const w = flat.fontWeight === 'bold' ? 700 : parseInt(flat.fontWeight, 10) || 400;
  const fontFamily = w >= 700 ? fonts.heading : w >= 500 ? fonts.bodyBold : fonts.body;
  return { fontFamily, fontWeight: 'normal' };
}

export function Text({ style, children, ...props }) {
  const { scale } = usePrefs();
  const nested = useContext(InsideText);
  const flat = StyleSheet.flatten(style) || {};
  const sized = brandFont(flat);
  // Nested <Text> without its own size inherits the (already scaled) parent size.
  if (flat.fontSize != null) sized.fontSize = flat.fontSize * scale;
  else if (!nested) sized.fontSize = BASE_SIZE * scale;
  if (flat.lineHeight != null) sized.lineHeight = flat.lineHeight * scale;
  return (
    <InsideText.Provider value>
      <RNText {...props} style={[style, sized]}>{children}</RNText>
    </InsideText.Provider>
  );
}

export const TextInput = forwardRef(function TextInput({ style, ...props }, ref) {
  const { scale } = usePrefs();
  const flat = StyleSheet.flatten(style) || {};
  return <RNTextInput ref={ref} {...props} style={[style, { fontFamily: fonts.body, fontSize: (flat.fontSize ?? BASE_SIZE) * scale }]} />;
});

/** Unscaled text (fixed-size glyphs such as the "A" text-size samples) that still uses the brand fonts. */
export function FixedText({ style, ...props }) {
  return <RNText {...props} style={[style, brandFont(StyleSheet.flatten(style) || {})]} />;
}

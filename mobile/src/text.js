// Text and TextInput that follow the user's text-size setting
import React, { createContext, forwardRef, useContext } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import { usePrefs } from './prefs';

const BASE_SIZE = 14;
const InsideText = createContext(false);

export function Text({ style, children, ...props }) {
  const { scale } = usePrefs();
  const nested = useContext(InsideText);
  const flat = StyleSheet.flatten(style) || {};
  const sized = {};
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
  return <RNTextInput ref={ref} {...props} style={[style, { fontSize: (flat.fontSize ?? BASE_SIZE) * scale }]} />;
});

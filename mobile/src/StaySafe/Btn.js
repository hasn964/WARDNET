// Small button used by the Stay Safe admin screens (same look as the app's primary / outline buttons).
import React from 'react';
import { Pressable } from 'react-native';
import { C, s } from '../styles';
import { Text } from '../text';
import { AccentFill } from '../ui';

export default function Btn({ title, onPress, outline = false, danger = false, disabled = false, style }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[s.button, outline && s.outline, danger && { backgroundColor: C.dangerBg, borderWidth: 1, borderColor: C.danger }, disabled && { opacity: 0.5 }, style]}>
      {!outline && !danger && <AccentFill />}
      <Text style={[s.buttonText, outline && s.outlineText, danger && { color: C.danger }]}>{title}</Text>
    </Pressable>
  );
}

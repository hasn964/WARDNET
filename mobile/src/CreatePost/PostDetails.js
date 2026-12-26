// Feeling, tagged people, location, music and sticker: shown in the preview and on feed cards.
import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';

export const FEELINGS = { happy: '😊', safe: '🛡️', grateful: '🙏', worried: '😟', angry: '😠', sad: '😢', warning: '⚠️', checking: '🔎' };
export const STICKERS = ['🛡️', '🔒', '⚠️', '🚨', '👀', '✅', '❌', '🎣', '💳', '📵', '🤝', '👏', '🔥', '❤️', '😂', '🤔'];

export function detailList(d, t) {
  return [
    d.feeling && { key: 'feeling', text: `${FEELINGS[d.feeling]} ${t(`cp.feel.${d.feeling}`)}` },
    d.people?.length && { key: 'people', icon: 'people-outline', text: t('cp.with', { names: d.people.map((p) => p.username).join(', ') }) },
    d.location && { key: 'location', icon: 'location-outline', text: d.location },
    d.music && { key: 'music', icon: 'musical-notes-outline', text: d.music },
  ].filter(Boolean);
}

/** onRemove(key) makes each tag removable (used while editing). */
export function DetailTags({ details, t, rtl, onRemove }) {
  const items = detailList(details, t);
  if (!items.length) return null;
  const row = rtl ? 'row-reverse' : 'row';
  return <View style={{ flexDirection: row, flexWrap: 'wrap', marginTop: 10 }}>
    {items.map((x) => <View key={x.key} style={{ flexDirection: row, alignItems: 'center', maxWidth: '100%', marginEnd: 8, marginBottom: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: C.accentSoft }}>
      {!!x.icon && <Ionicons name={x.icon} size={14} color={C.accent} style={{ marginHorizontal: 3 }} />}
      <Text style={{ color: C.text, fontSize: 12, fontWeight: '700', flexShrink: 1 }}>{x.text}</Text>
      {!!onRemove && <Ionicons name="close" size={15} color={C.muted} style={{ marginHorizontal: 3 }} onPress={() => onRemove(x.key)} accessibilityLabel={t('cp.remove')} />}
    </View>)}
  </View>;
}

// Small bottom sheets opened from the Create Post screen. Drawn inside that screen (not as
// separate Modals, which stack badly on iOS).
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from '../styles';
import { radius } from '../theme';
import { Text, TextInput } from '../text';
import { FEELINGS, STICKERS } from './PostDetails';

export function Sheet({ title, onClose, t, rtl, children }) {
  return <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' }}>
    <Pressable onPress={onClose} accessibilityLabel={t('cp.done')} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrimStrong }} />
    <View style={{ maxHeight: '85%', backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: C.line, padding: 16 }}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', marginBottom: 8 }}>
        <Text style={[s.title, { flex: 1, marginBottom: 0, textAlign: rtl ? 'right' : 'left' }]}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button"><Text style={{ color: C.accent, fontWeight: '700' }}>{t('cp.done')}</Text></Pressable>
      </View>
      {children}
    </View>
  </View>;
}

export function PeopleSheet({ api, selected, onToggle, t, rtl, ...props }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  useEffect(() => {
    const id = setTimeout(() => api(`/api/users/search/?q=${encodeURIComponent(q.trim())}`).then(setList).catch(() => setList([])), 250);
    return () => clearTimeout(id);
  }, [api, q]);
  const row = rtl ? 'row-reverse' : 'row';
  return <Sheet t={t} rtl={rtl} title={t('cp.people')} {...props}>
    <TextInput value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} placeholder={t('soc.searchPeople')} placeholderTextColor={C.muted}
      style={[s.input, { textAlign: rtl ? 'right' : 'left' }]} />
    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 280 }}>
      {list === null ? <ActivityIndicator color={C.accent} />
        : !list.filter((p) => !p.is_me).length ? <Text style={[s.muted, { textAlign: 'center', padding: 16 }]}>{t('soc.noUsers')}</Text>
          : list.filter((p) => !p.is_me).map((p) => {
            const on = selected.some((x) => x.id === p.id);
            return <Pressable key={p.id} onPress={() => onToggle({ id: p.id, username: p.username })} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={{ flexDirection: row, alignItems: 'center', paddingVertical: 11 }}>
              <Text style={[s.strong, { flex: 1, textAlign: rtl ? 'right' : 'left' }]}>{p.username}</Text>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? C.accent : C.muted} />
            </Pressable>;
          })}
    </ScrollView>
  </Sheet>;
}

/** Free text: used for location and music. */
export function TextSheet({ value, placeholder, hint, onSave, t, rtl, ...props }) {
  const [text, setText] = useState(value || '');
  const save = () => onSave(text.trim() || null);
  return <Sheet t={t} rtl={rtl} {...props} onClose={save}>
    <TextInput value={text} onChangeText={setText} autoFocus maxLength={100} placeholder={placeholder} placeholderTextColor={C.muted} returnKeyType="done" onSubmitEditing={save}
      style={[s.input, { textAlign: rtl ? 'right' : 'left' }]} />
    <Text style={[s.muted, { textAlign: rtl ? 'right' : 'left' }]}>{hint}</Text>
  </Sheet>;
}

export function FeelingSheet({ value, onPick, t, rtl, ...props }) {
  const row = rtl ? 'row-reverse' : 'row';
  return <Sheet t={t} rtl={rtl} title={t('cp.feeling')} {...props}>
    <ScrollView><View style={{ flexDirection: row, flexWrap: 'wrap' }}>
      {Object.keys(FEELINGS).map((k) => <Pressable key={k} onPress={() => onPick(value === k ? null : k)} accessibilityRole="button" accessibilityState={{ selected: value === k }}
        style={[s.chip, value === k && { borderColor: C.accent, backgroundColor: C.accentSoft }]}>
        <Text style={s.text}>{FEELINGS[k]} {t(`cp.feel.${k}`)}</Text>
      </Pressable>)}
    </View></ScrollView>
  </Sheet>;
}

export function StickerSheet({ value, onPick, t, rtl, ...props }) {
  return <Sheet t={t} rtl={rtl} title={t('cp.stickers')} {...props}>
    <ScrollView><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {STICKERS.map((x) => <Pressable key={x} onPress={() => onPick(value === x ? null : x)} accessibilityRole="button" accessibilityLabel={x}
        style={{ width: '25%', alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: value === x ? C.accentSoft : 'transparent' }}>
        <Text style={{ fontSize: 34, lineHeight: 44 }}>{x}</Text>
      </Pressable>)}
    </View></ScrollView>
  </Sheet>;
}

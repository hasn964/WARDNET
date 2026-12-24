// Admin: list every guide (including hidden ones), create a new one, or open one to edit.
// Admin screens are English only, like the app's existing admin dashboard.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s, withAlpha } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';
import Btn from './Btn';
import GuideLogo from './GuideLogo';
import GuideForm from './GuideForm';

export default function AdminGuides({ api, base, onBack }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined = list, null = new guide, number = guide id

  const load = useCallback(async () => {
    setError('');
    try { setItems((await api('/api/admin/guides/')).items); }
    catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { if (editing === undefined) load(); }, [load, editing]);

  if (editing !== undefined) {
    return <GuideForm api={api} base={base} id={editing} onClose={() => setEditing(undefined)} />;
  }

  return (
    <View style={s.feed}>
      <Pressable onPress={onBack} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, paddingBottom: 0 }}>
        <Ionicons name="chevron-back" size={22} color={C.accent} />
        <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>Back to guides</Text>
      </Pressable>
      <View style={{ padding: 16 }}>
        <Text style={s.title}>Manage app guides</Text>
        <Text style={s.muted}>Changes appear in every user's Stay Safe screen right away. Hidden guides are only visible here.</Text>
      </View>
      <View style={{ paddingHorizontal: 14 }}>
        <Btn title="+ New app guide" onPress={() => setEditing(null)} />
      </View>

      {!!error && <Text style={s.warning}>{error}</Text>}
      {!items && !error && <ActivityIndicator color={C.accent} style={{ marginTop: 30 }} />}
      {items && !items.length && <Text style={[s.muted, { textAlign: 'center', padding: 30 }]}>No guides yet.</Text>}

      {(items || []).map((g) => (
        <Pressable key={g.id} onPress={() => setEditing(g.id)} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, marginTop: 10, padding: 12, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: radius.md }}>
          <GuideLogo logo={g.logo} base={base} size={44} />
          <View style={{ flex: 1, marginHorizontal: 12 }}>
            <Text style={s.strong}>{g.name}</Text>
            <Text style={s.muted}>{g.step_count} steps · order {g.sort_order}</Text>
          </View>
          {!g.is_active && (
            <View style={{ borderColor: C.warn, borderWidth: 1, backgroundColor: withAlpha(C.warn, 0.12), borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginEnd: 8 }}>
              <Text style={{ color: C.warn, fontSize: 10, fontWeight: '800' }}>HIDDEN</Text>
            </View>
          )}
          <Ionicons name="create-outline" size={20} color={C.muted} />
        </Pressable>
      ))}
    </View>
  );
}

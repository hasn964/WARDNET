// "App Security Guides": grid of apps (logo + name). Tap one to open its steps. Admins also get "Manage guides".
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';
import { usePrefs } from '../prefs';
import { FadeIn, stagger } from '../motion';
import GuideLogo from './GuideLogo';

export default function AppGuides({ api, base, isAdmin, onBack, onOpen, onManage }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const dir = { row: rtl ? 'row-reverse' : 'row', align: rtl ? 'right' : 'left' };
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setItems((await api('/api/guides/')).items); }
    catch (e) { setError(e.message || t('ss.guides.error')); }
  }, [api, t]);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={s.feed}>
      <Pressable onPress={onBack} hitSlop={10} style={{ flexDirection: dir.row, alignItems: 'center', padding: 14, paddingBottom: 0 }}>
        <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color={C.accent} />
        <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>{t('ss.back')}</Text>
      </Pressable>
      <View style={{ padding: 16 }}>
        <Text style={[s.title, { textAlign: dir.align }]}>{t('ss.guides.title')}</Text>
        <Text style={[s.muted, { textAlign: dir.align }]}>{t('ss.guides.sub')}</Text>
      </View>

      {isAdmin && (
        <Pressable onPress={onManage} hitSlop={8} style={{ flexDirection: dir.row, alignItems: 'center', paddingHorizontal: 18, paddingBottom: 12 }}>
          <Ionicons name="create-outline" size={18} color={C.accent} />
          <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 6 }}>{t('ss.guides.manage')}</Text>
        </Pressable>
      )}

      {!items && !error && <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />}
      {!!error && (
        <View style={{ alignItems: 'center', padding: 30 }}>
          <Text style={[s.warning, { textAlign: 'center' }]}>{error}</Text>
          <Pressable onPress={load} hitSlop={8} style={{ marginTop: 12 }}><Text style={{ color: C.accent, fontWeight: '700' }}>{t('login.retry')}</Text></Pressable>
        </View>
      )}
      {items && !items.length && !error && (
        <View style={{ alignItems: 'center', padding: 30 }}>
          <Ionicons name="apps-outline" size={42} color={C.muted} />
          <Text style={[s.muted, { textAlign: 'center', marginTop: 10 }]}>{t('ss.guides.empty')}</Text>
        </View>
      )}

      <View style={{ flexDirection: dir.row, flexWrap: 'wrap', paddingHorizontal: 10 }}>
        {(items || []).map((g, i) => (
          <FadeIn key={g.id} delay={stagger(Math.min(i, 8))} style={{ width: '33.33%', padding: 4 }}>
            <Pressable onPress={() => onOpen(g.id)} accessibilityRole="button" accessibilityLabel={g.name}
              style={{ alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: radius.md }}>
              <GuideLogo logo={g.logo} base={base} size={56} />
              <Text numberOfLines={2} style={[s.strong, { marginTop: 8, fontSize: 13, textAlign: 'center' }]}>{g.name}</Text>
            </Pressable>
          </FadeIn>
        ))}
      </View>
    </View>
  );
}

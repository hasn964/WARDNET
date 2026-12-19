// One app's security guide: the ordered steps, each with an optional description.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s, withAlpha } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';
import { usePrefs } from '../prefs';
import { FadeIn, stagger } from '../motion';
import GuideLogo from './GuideLogo';

export default function AppGuideDetail({ api, base, id, onBack }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const dir = { row: rtl ? 'row-reverse' : 'row', align: rtl ? 'right' : 'left' };
  const [guide, setGuide] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setGuide(await api(`/api/guides/${id}/`)); }
    catch (e) { setError(e.status === 404 ? t('ss.guides.gone') : (e.message || t('ss.guides.error'))); }
  }, [api, id, t]);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={s.feed}>
      <Pressable onPress={onBack} hitSlop={10} style={{ flexDirection: dir.row, alignItems: 'center', padding: 14, paddingBottom: 0 }}>
        <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color={C.accent} />
        <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>{t('ss.guides.back')}</Text>
      </Pressable>

      {!guide && !error && <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />}
      {!!error && <Text style={[s.warning, { margin: 16 }]}>{error}</Text>}

      {guide && (
        <>
          <View style={{ flexDirection: dir.row, alignItems: 'center', padding: 16 }}>
            <GuideLogo logo={guide.logo} base={base} size={64} />
            <View style={{ flex: 1, marginHorizontal: 14 }}>
              <Text style={[s.title, { textAlign: dir.align }]}>{guide.name}</Text>
              <Text style={[s.muted, { textAlign: dir.align }]}>{t('ss.guides.steps', { n: guide.steps.length })}</Text>
            </View>
          </View>
          {guide.steps.map((st, i) => (
            <FadeIn key={st.position} delay={stagger(Math.min(i, 8))}>
              <View style={{ flexDirection: dir.row, marginHorizontal: 14, marginBottom: 10, padding: 14, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: radius.md }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: withAlpha(C.accent, 0.14), alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: C.accent, fontWeight: '800' }}>{st.position}</Text>
                </View>
                <View style={{ flex: 1, marginHorizontal: 12 }}>
                  <Text style={[s.strong, { textAlign: dir.align }]}>{st.title}</Text>
                  {!!st.description && <Text style={[s.muted, { marginTop: 4, textAlign: dir.align }]}>{st.description}</Text>}
                </View>
              </View>
            </FadeIn>
          ))}
        </>
      )}
    </View>
  );
}

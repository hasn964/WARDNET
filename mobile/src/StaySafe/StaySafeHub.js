// Stay Safe hub: list of safety features. Add a new feature by adding an entry to FEATURES.
import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s, withAlpha } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';
import { usePrefs } from '../prefs';
import { FadeIn, stagger } from '../motion';

const FEATURES = [
  { key: 'tips',    icon: 'bulb-outline',             title: 'ss.tips.title',    sub: 'ss.tips.card' },
  { key: 'guides',  icon: 'apps-outline',             title: 'ss.guides.title',  sub: 'ss.guides.card' },
  { key: 'checker', icon: 'shield-checkmark-outline', title: 'pc.title',         sub: 'ss.checker.card' },
];

export default function StaySafeHub({ onOpen }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const dir = { row: rtl ? 'row-reverse' : 'row', align: rtl ? 'right' : 'left' };
  return (
    <View style={s.feed}>
      <View style={{ padding: 16 }}>
        <Text style={[s.title, { textAlign: dir.align }]}>{t('nav.staysafe')}</Text>
        <Text style={[s.muted, { textAlign: dir.align }]}>{t('ss.sub')}</Text>
      </View>
      {FEATURES.map((f, i) => (
        <FadeIn key={f.key} delay={stagger(i)}>
          <Pressable onPress={() => onOpen(f.key)} style={{ marginHorizontal: 14, marginBottom: 12, padding: 16, flexDirection: dir.row, alignItems: 'center', backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: radius.md }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: withAlpha(C.accent, 0.12), alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={f.icon} size={26} color={C.accent} />
            </View>
            <View style={{ flex: 1, marginHorizontal: 14 }}>
              <Text style={[s.strong, { fontSize: 16, textAlign: dir.align }]}>{t(f.title)}</Text>
              <Text style={[s.muted, { marginTop: 2, textAlign: dir.align }]}>{t(f.sub)}</Text>
            </View>
            <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={C.muted} />
          </Pressable>
        </FadeIn>
      ))}
    </View>
  );
}

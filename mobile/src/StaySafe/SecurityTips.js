// Security Tips: actionable steps for keeping the phone safe. Static content, no network.
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s, withAlpha } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';
import { usePrefs } from '../prefs';
import { FadeIn, stagger } from '../motion';
import { TIPS } from './tipsData';

export default function SecurityTips({ onBack, onOpenChecker }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const dir = { row: rtl ? 'row-reverse' : 'row', align: rtl ? 'right' : 'left' };
  const [open, setOpen] = useState(null);

  return (
    <View style={s.feed}>
      <Pressable onPress={onBack} hitSlop={10} style={{ flexDirection: dir.row, alignItems: 'center', padding: 14, paddingBottom: 0 }}>
        <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color={C.accent} />
        <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>{t('ss.back')}</Text>
      </Pressable>
      <View style={{ padding: 16 }}>
        <Text style={[s.title, { textAlign: dir.align }]}>{t('ss.tips.title')}</Text>
        <Text style={[s.muted, { textAlign: dir.align }]}>{t('ss.tips.sub')}</Text>
      </View>

      {TIPS.map((tip, i) => {
        const isOpen = open === tip.id;
        return (
          <FadeIn key={tip.id} delay={stagger(Math.min(i, 8))}>
            <View style={{ marginHorizontal: 14, marginBottom: 10, backgroundColor: C.card, borderColor: isOpen ? C.accent : C.line, borderWidth: 1, borderRadius: radius.md }}>
              <Pressable onPress={() => setOpen(isOpen ? null : tip.id)} style={{ flexDirection: dir.row, alignItems: 'center', padding: 14 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: withAlpha(C.accent, 0.12), alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={tip.icon} size={22} color={C.accent} />
                </View>
                <Text style={[s.strong, { flex: 1, marginHorizontal: 12, textAlign: dir.align }]}>{t(`tips.${tip.id}.title`)}</Text>
                <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
              </Pressable>
              {isOpen && (
                <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                  {Array.from({ length: tip.steps }, (_, n) => (
                    <View key={n} style={{ flexDirection: dir.row, marginTop: 8 }}>
                      <Text style={{ color: C.accent, fontWeight: '800', marginHorizontal: 6 }}>{n + 1}.</Text>
                      <Text style={[s.muted, { flex: 1, textAlign: dir.align }]}>{t(`tips.${tip.id}.s${n + 1}`)}</Text>
                    </View>
                  ))}
                  {tip.checker && (
                    <Pressable onPress={onOpenChecker} hitSlop={8} style={{ flexDirection: dir.row, alignItems: 'center', marginTop: 14 }}>
                      <Ionicons name="shield-checkmark" size={16} color={C.accent} />
                      <Text style={{ color: C.accent, fontWeight: '700', fontSize: 13, marginHorizontal: 6 }}>{t('ss.openChecker')}</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          </FadeIn>
        );
      })}
    </View>
  );
}

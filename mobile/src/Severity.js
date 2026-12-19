// Cybersecurity severity levels: one definition used everywhere (badges, dropdown, colours, icons).
// Levels follow the usual industry scale: Critical > High > Medium > Low > Informational.
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s, withAlpha } from './styles';
import { radius } from './theme';
import { Text } from './text';
import { usePrefs } from './prefs';

// `color` is the badge fill, `on` the text/icon colour that stays readable on it (dark and light theme).
export const SEVERITIES = [
  { key: 'CRITICAL',      color: '#7F1D1D', on: '#FFFFFF', icon: 'skull' },
  { key: 'HIGH',          color: '#DC2626', on: '#FFFFFF', icon: 'alert-circle' },
  { key: 'MEDIUM',        color: '#F97316', on: '#1A0F00', icon: 'warning' },
  { key: 'LOW',           color: '#EAB308', on: '#1A1400', icon: 'arrow-down-circle' },
  { key: 'INFORMATIONAL', color: '#2563EB', on: '#FFFFFF', icon: 'information-circle' },
];

export const severityMeta = (level) => SEVERITIES.find((x) => x.key === String(level || '').toUpperCase()) || null;
export const severityColor = (level) => (severityMeta(level) || { color: C.muted }).color;

const SIZES = {
  sm: { font: 9,  padX: 7,  padY: 2, icon: 11, gap: 3 },
  md: { font: 11, padX: 10, padY: 4, icon: 14, gap: 5 },
  lg: { font: 13, padX: 14, padY: 6, icon: 18, gap: 6 },
};

/** Coloured pill with an icon and the level name. `short` uses "INFO" for Informational (tight spaces). */
export function SeverityBadge({ level, size = 'md', short = false, style }) {
  const { t } = usePrefs();
  const meta = severityMeta(level);
  if (!meta) return null;
  const z = SIZES[size] || SIZES.md;
  const label = t(short ? `sev.short.${meta.key}` : `sev.${meta.key}`);
  return (
    <View accessibilityLabel={`${t('sev.label')}: ${t(`sev.${meta.key}`)}`}
      style={[{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: meta.color, borderRadius: 999,
        borderWidth: 1, borderColor: withAlpha(meta.on, 0.28), paddingHorizontal: z.padX, paddingVertical: z.padY }, style]}>
      <Ionicons name={meta.icon} size={z.icon} color={meta.on} />
      <Text numberOfLines={1} style={{ color: meta.on, fontSize: z.font, fontWeight: '800', letterSpacing: 0.7, marginLeft: z.gap }}>{label.toUpperCase()}</Text>
    </View>
  );
}

/** Dropdown to pick a level. `value` is a level key or null; `onChange(key)` is called on selection. */
export function SeveritySelect({ value, onChange, label }) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  return (
    <View>
      {!!label && <Text style={s.label}>{label}</Text>}
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={label || t('sev.label')}
        style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        {severityMeta(value) ? <SeverityBadge level={value} /> : <Text style={{ color: C.muted }}>{t('sev.choose')}</Text>}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
      </Pressable>
      {open && (
        <View style={{ marginTop: 6, borderWidth: 1, borderColor: C.line, borderRadius: radius.md, backgroundColor: C.card, overflow: 'hidden' }}>
          {SEVERITIES.map((x, i) => {
            const on = x.key === value;
            return (
              <Pressable key={x.key} onPress={() => { onChange(x.key); setOpen(false); }} accessibilityRole="button"
                accessibilityState={{ selected: on }} accessibilityLabel={t(`sev.${x.key}`)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 11,
                  borderTopWidth: i ? 1 : 0, borderTopColor: C.line, backgroundColor: on ? withAlpha(x.color, 0.16) : 'transparent' }}>
                <SeverityBadge level={x.key} />
                {on && <Ionicons name="checkmark" size={18} color={C.accent} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

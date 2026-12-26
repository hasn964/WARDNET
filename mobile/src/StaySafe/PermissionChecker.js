// Permission Checker (Android only, read-only). Lives inside the Stay Safe module.
// Home: summary + apps sorted by risk. Details: every granted permission explained, with a button
// that opens Android's own App-info screen so the USER can remove permissions. Nothing is changed here.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, s, withAlpha } from '../styles';
import { radius } from '../theme';
import { Text } from '../text';
import { AccentFill } from '../ui';
import { usePrefs } from '../prefs';
import { FadeIn, stagger } from '../motion';
import { analyzeApp, mainGroups, RISK_ORDER } from '../permissionRisk';
import { getInstalledApps, isAndroid, isNativeAvailable, openAppSettings } from '../../modules/permission-checker';

const riskColor = (risk) => (risk === 'high' ? C.heat.high : risk === 'check' ? C.heat.medium : C.accent);
const levelColor = (level) => (level === 'high' ? C.heat.high : C.heat.medium);
const riskIcon = (risk) => (risk === 'high' ? 'warning' : risk === 'check' ? 'eye' : 'checkmark-circle');

export default function PermissionChecker({ onBack: onExit }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const dir = { row: rtl ? 'row-reverse' : 'row', align: rtl ? 'right' : 'left' };

  const [apps, setApps] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null); // packageName

  const scan = useCallback(async () => {
    setLoading(true); setError('');
    try { setApps(await getInstalledApps()); }
    catch (e) { setError(t('pc.error')); }
    finally { setLoading(false); }
  }, [t]);

  useEffect(() => { if (isAndroid && isNativeAvailable) scan(); }, [scan]);

  const rows = useMemo(() => (apps || [])
    .map((app) => ({ app, ...analyzeApp(app) }))
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || a.app.appName.localeCompare(b.app.appName)), [apps]);

  const counts = useMemo(() => ({
    high: rows.filter((r) => r.risk === 'high').length,
    check: rows.filter((r) => r.risk === 'check').length,
    normal: rows.filter((r) => r.risk === 'normal').length,
  }), [rows]);

  if (!isAndroid) return <Notice icon="logo-android" title={t('pc.androidOnly')} sub={t('pc.androidOnlySub')} dir={dir} t={t} onBack={onExit} />;
  if (!isNativeAvailable) return <Notice icon="construct-outline" title={t('pc.needsBuild')} sub={t('pc.needsBuildSub')} dir={dir} t={t} onBack={onExit} />;

  const current = selected ? rows.find((r) => r.app.packageName === selected) : null;
  if (current) return <Details row={current} t={t} dir={dir} onBack={() => setSelected(null)} />;

  return (
    <View style={s.feed}>
      <HubBack onBack={onExit} t={t} dir={dir} />
      <View style={{ padding: 16 }}>
        <Text style={[s.title, { textAlign: dir.align }]}>{t('pc.title')}</Text>
        <Text style={[s.muted, { textAlign: dir.align }]}>{t('pc.sub')}</Text>
      </View>

      <View style={{ flexDirection: dir.row, paddingHorizontal: 14, gap: 8 }}>
        {['high', 'check', 'normal'].map((k) => (
          <View key={k} style={{ flex: 1, backgroundColor: withAlpha(riskColor(k), 0.12), borderColor: riskColor(k), borderWidth: 1, borderRadius: radius.md, padding: 12, alignItems: 'center' }}>
            <Text style={{ color: riskColor(k), fontSize: 26, fontWeight: '800' }}>{counts[k]}</Text>
            <Text style={{ color: riskColor(k), fontSize: 11, fontWeight: '700' }}>{t(`pc.sum.${k}`)}</Text>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: dir.row, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 12 }}>
        <Text style={s.muted}>{apps ? t('pc.scanned', { n: apps.length }) : ''}</Text>
        <Pressable onPress={scan} disabled={loading} hitSlop={8} style={{ flexDirection: dir.row, alignItems: 'center', opacity: loading ? 0.5 : 1 }}>
          <Ionicons name="refresh" size={16} color={C.accent} />
          <Text style={{ color: C.accent, fontWeight: '700', fontSize: 13, marginHorizontal: 6 }}>{t('pc.rescan')}</Text>
        </Pressable>
      </View>

      {!!error && <Text style={s.warning}>{error}</Text>}
      {loading && !apps && (
        <View style={{ alignItems: 'center', padding: 40 }}>
          <ActivityIndicator color={C.accent} />
          <Text style={[s.muted, { marginTop: 10 }]}>{t('pc.scanning')}</Text>
        </View>
      )}

      {rows.map((row, i) => (
        <FadeIn key={row.app.packageName} delay={stagger(Math.min(i, 8))}>
          <AppRow row={row} t={t} dir={dir} onPress={() => setSelected(row.app.packageName)} />
        </FadeIn>
      ))}
    </View>
  );
}

function AppIcon({ icon, size = 44 }) {
  return icon
    ? <Image source={{ uri: `data:image/png;base64,${icon}` }} style={{ width: size, height: size, borderRadius: size * 0.22 }} />
    : <View style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: C.inset, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="cube-outline" size={size * 0.5} color={C.muted} />
    </View>;
}

function RiskBadge({ risk, t }) {
  const c = riskColor(risk);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: withAlpha(c, 0.14), borderColor: c, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Ionicons name={riskIcon(risk)} size={11} color={c} />
      <Text style={{ color: c, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8, marginStart: 4 }}>{t(`pc.risk.${risk}`)}</Text>
    </View>
  );
}

function AppRow({ row, t, dir, onPress }) {
  const groups = mainGroups(row.findings);
  const shown = groups.slice(0, 3);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={row.app.appName}
      style={{ flexDirection: dir.row, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <AppIcon icon={row.app.icon} />
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <View style={{ flexDirection: dir.row, alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[s.strong, { flexShrink: 1, textAlign: dir.align }]} numberOfLines={1}>{row.app.appName}</Text>
          <View style={{ marginHorizontal: 8 }}><RiskBadge risk={row.risk} t={t} /></View>
        </View>
        <Text style={[s.muted, { marginTop: 3, textAlign: dir.align }]} numberOfLines={1}>
          {shown.length ? shown.map((g) => t(`pc.group.${g}`)).join(' · ') + (groups.length > 3 ? ' · ' + t('pc.more', { n: groups.length - 3 }) : '') : t('pc.none')}
        </Text>
      </View>
      <Ionicons name={dir.row === 'row' ? 'chevron-forward' : 'chevron-back'} size={16} color={C.muted} />
    </Pressable>
  );
}

function Details({ row, t, dir, onBack }) {
  const [showOther, setShowOther] = useState(false);
  const { app, risk, findings, other } = row;
  return (
    <View style={s.feed}>
      <Pressable onPress={onBack} hitSlop={10} style={{ flexDirection: dir.row, alignItems: 'center', padding: 14 }}>
        <Ionicons name={dir.row === 'row' ? 'chevron-back' : 'chevron-forward'} size={22} color={C.accent} />
        <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>{t('pc.back')}</Text>
      </Pressable>

      <View style={{ flexDirection: dir.row, alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14 }}>
        <AppIcon icon={app.icon} size={58} />
        <View style={{ flex: 1, marginHorizontal: 14 }}>
          <Text style={[s.title, { marginBottom: 2, textAlign: dir.align }]} numberOfLines={2}>{app.appName}</Text>
          <Text style={[s.muted, { textAlign: dir.align }]} numberOfLines={1}>{app.packageName}</Text>
          <View style={{ marginTop: 8, alignSelf: dir.row === 'row' ? 'flex-start' : 'flex-end' }}><RiskBadge risk={risk} t={t} /></View>
        </View>
      </View>

      <View style={{ paddingHorizontal: 14 }}>
        {!findings.length && <Text style={[s.muted, { padding: 8, textAlign: dir.align }]}>{t('pc.safeApp')}</Text>}
        {findings.map((f, i) => (
          <FadeIn key={f.id} delay={stagger(Math.min(i, 8))}>
            <View style={{ flexDirection: dir.row, backgroundColor: C.card, borderRadius: radius.md, borderWidth: 1, borderColor: C.line, marginBottom: 8, overflow: 'hidden' }}>
              <View style={{ width: 5, backgroundColor: levelColor(f.level) }} />
              <View style={{ flex: 1, padding: 12 }}>
                <View style={{ flexDirection: dir.row, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Text style={{ color: levelColor(f.level), fontWeight: '800', fontSize: 14, textAlign: dir.align }}>{t(`pc.group.${f.group}`)}</Text>
                  {f.special && (
                    <View style={{ marginHorizontal: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: C.line, paddingHorizontal: 7, paddingVertical: 1 }}>
                      <Text style={{ color: C.muted, fontSize: 9.5, fontWeight: '700' }}>{t('pc.special')}</Text>
                    </View>
                  )}
                </View>
                <Text style={[s.text, { marginTop: 4, textAlign: dir.align }]}>{t(`pc.exp.${f.explain}`)}</Text>
                {!f.special && <Text style={[s.small, { marginTop: 6, textAlign: dir.align }]} numberOfLines={1}>{f.id.replace('android.permission.', '')}</Text>}
              </View>
            </View>
          </FadeIn>
        ))}

        {!!other.length && (
          <View style={{ marginTop: 4 }}>
            <Pressable onPress={() => setShowOther((v) => !v)} hitSlop={8} style={{ flexDirection: dir.row, alignItems: 'center', paddingVertical: 8 }}>
              <Ionicons name={showOther ? 'chevron-up' : 'chevron-down'} size={16} color={C.muted} />
              <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', marginHorizontal: 6 }}>{showOther ? t('pc.hideOther') : t('pc.other', { n: other.length })}</Text>
            </Pressable>
            {showOther && other.map((p) => (
              <Text key={p} style={[s.small, { paddingVertical: 3, textAlign: dir.align }]} numberOfLines={1}>{p.replace('android.permission.', '')}</Text>
            ))}
          </View>
        )}
      </View>

      <View style={{ padding: 16 }}>
        <Pressable accessibilityRole="button" onPress={() => openAppSettings(app.packageName)} style={s.button}>
          <AccentFill />
          <Text style={s.buttonText}>{t('pc.openSettings')}</Text>
          <Ionicons name="open-outline" size={20} color={C.onAccent} />
        </Pressable>
        <Text style={[s.muted, { marginTop: 10, textAlign: dir.align }]}>{t('pc.openHint')}</Text>
      </View>
    </View>
  );
}

function HubBack({ onBack, t, dir }) {
  if (!onBack) return null;
  return (
    <Pressable onPress={onBack} hitSlop={10} style={{ flexDirection: dir.row, alignItems: 'center', padding: 14, paddingBottom: 0 }}>
      <Ionicons name={dir.row === 'row' ? 'chevron-back' : 'chevron-forward'} size={22} color={C.accent} />
      <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>{t('ss.back')}</Text>
    </Pressable>
  );
}

function Notice({ icon, title, sub, dir, t, onBack }) {
  return (
    <View style={s.feed}>
      <HubBack onBack={onBack} t={t} dir={dir} />
      <View style={{ alignItems: 'center', padding: 36, marginTop: 30 }}>
        <Ionicons name={icon} size={46} color={C.muted} />
        <Text style={[s.strong, { marginTop: 12, fontSize: 17 }]}>{title}</Text>
        <Text style={[s.muted, { textAlign: 'center', marginTop: 8 }]}>{sub}</Text>
      </View>
    </View>
  );
}

// Settings: account + photo, dark/light mode, text size (presets + slider), language, about
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, BackHandler, Easing, Image, PanResponder, Platform, Pressable, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from './styles';
import { colors } from './theme';
import { FixedText as RNText, Text } from './text';
import { FadeIn, NATIVE, ScalePress, SlideIn, smooth } from './motion';
import { SCALE_MAX, SCALE_MIN, SCALE_PRESETS, usePrefs } from './prefs';
import { LANGUAGES } from './i18n';

const VERSION = Constants.expoConfig?.version || '1.0.0';

/** Round account photo, or the first letter of the name when there is no photo. */
export function Avatar({ uri, name, size = 40, ring = false }) {
  const inner = uri
    ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.line }} />
    : (
      <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, borderWidth: size > 50 ? 3 : 1.5 }]}>
        <RNText style={[s.avatarText, { fontSize: size * 0.42 }]}>{(name || 'U')[0].toUpperCase()}</RNText>
      </View>
    );
  if (!ring) return inner;
  return <View style={{ padding: 3, borderRadius: size, borderWidth: 2.5, borderColor: C.accent }}>{inner}</View>;
}

export default function SettingsScreen({ user, avatar, onAvatar, onLogout, onAdmin }) {
  const { t, lang } = usePrefs();
  const [sub, setSub] = useState(null); // null | 'language' | 'about'
  const [dir, setDir] = useState(1);
  const open = (k) => { setDir(1); setSub(k); };
  const back = () => { setDir(-1); setSub(null); };

  // Android back button closes the sub-page first
  useEffect(() => {
    if (!sub) return undefined;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => h.remove();
  }, [sub]);

  return (
    <View style={s.feed}>
      <SlideIn key={sub || 'main'} dir={dir}>
        {sub === 'language' ? <LanguagePage onBack={back} />
          : sub === 'about' ? <AboutPage onBack={back} />
            : (
              <View>
                <Text style={[s.title, { fontSize: 24, paddingHorizontal: 16, paddingTop: 14 }]}>{t('set.title')}</Text>
                <Appearance />
                <Group title={t('set.general')}>
                  <Row icon="language-outline" label={t('set.language')} value={LANGUAGES.find((l) => l.key === lang)?.native} onPress={() => open('language')} />
                  <Row icon="information-circle-outline" label={t('set.about')} onPress={() => open('about')} />
                  {user.role === 'ADMIN' && <Row icon="shield-outline" label={t('set.admin')} onPress={onAdmin} last />}
                </Group>
                <ScalePress onPress={onLogout} style={[s.button, { backgroundColor: C.dangerBg, borderWidth: 1, borderColor: C.danger, marginHorizontal: 12, marginTop: 4, flexDirection: 'row', justifyContent: 'center' }]}>
                  <Ionicons name="log-out-outline" size={18} color={C.danger} style={{ marginRight: 8 }} />
                  <Text style={[s.buttonText, { color: C.danger }]}>{t('set.logout')}</Text>
                </ScalePress>
                <Text style={[s.small, { textAlign: 'center', marginTop: 14 }]}>WardNet · {t('about.version', { v: VERSION })}</Text>
              </View>
            )}
      </SlideIn>
    </View>
  );
}

/* ---------------- Profile tab ---------------- */

export function ProfileScreen({ user, avatar, onAvatar }) {
  const { t } = usePrefs();
  return (
    <View style={s.feed}>
      <Text style={[s.title, { fontSize: 24, paddingHorizontal: 16, paddingTop: 14 }]}>{t('profile.title')}</Text>
      <AccountCard user={user} avatar={avatar} onAvatar={onAvatar} />
      <Group title={t('profile.details')}>
        <View style={[s.between, { paddingVertical: 12 }]}><Text style={s.muted}>{t('login.username')}</Text><Text style={s.strong}>@{user.username}</Text></View>
        {!!user.phone && <View style={[s.between, { paddingVertical: 12 }]}><Text style={s.muted}>{t('login.phone')}</Text><Text style={s.strong}>{user.phone}</Text></View>}
        <View style={[s.between, { paddingVertical: 12 }]}><Text style={s.muted}>{t('profile.role')}</Text><Text style={s.strong}>{user.role}</Text></View>
      </Group>
    </View>
  );
}

/* ---------------- Account ---------------- */

function AccountCard({ user, avatar, onAvatar }) {
  const { t } = usePrefs();
  async function pick() {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5, base64: Platform.OS === 'web',
      });
      if (r.canceled) return;
      const a = r.assets[0];
      let uri = a.uri;
      if (Platform.OS === 'web') {
        if (!uri.startsWith('data:') && a.base64) uri = `data:${a.mimeType || 'image/jpeg'};base64,${a.base64}`;
      } else {
        // Copy out of the picker's temporary cache so the photo survives restarts
        try { const dest = new File(Paths.document, `avatar_${Date.now()}.jpg`); new File(uri).copy(dest); uri = dest.uri; } catch { /* keep original uri */ }
      }
      onAvatar(uri);
    } catch { /* picker cancelled or unavailable */ }
  }
  return (
    <FadeIn style={[s.panel, { alignItems: 'center', paddingVertical: 22, marginTop: 12 }]}>
      <View>
        <Avatar uri={avatar} name={user.username} size={92} ring />
        <ScalePress onPress={pick} scaleTo={0.85} accessibilityLabel={t('set.changePhoto')}
          style={{ position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.card }}>
          <Ionicons name="camera" size={16} color={C.onAccent} />
        </ScalePress>
      </View>
      <Text style={[s.title, { fontSize: 20, marginTop: 12, marginBottom: 2 }]}>@{user.username}</Text>
      {!!user.phone && <Text style={s.muted}>{user.phone}</Text>}
      <View style={[s.badge, { marginTop: 10 }]}><Text style={s.badgeText}>{user.role}</Text></View>
      <View style={[s.row, { marginTop: 14 }]}>
        <Pressable onPress={pick} hitSlop={6}><Text style={[s.strong, { color: C.accent, fontSize: 13 }]}>{t('set.changePhoto')}</Text></Pressable>
        {!!avatar && (
          <>
            <Text style={[s.muted, { marginHorizontal: 10 }]}>·</Text>
            <Pressable onPress={() => onAvatar(null)} hitSlop={6}><Text style={[s.strong, { color: C.muted, fontSize: 13 }]}>{t('set.removePhoto')}</Text></Pressable>
          </>
        )}
      </View>
      <Text style={[s.small, { marginTop: 6 }]}>{t('set.photoNote')}</Text>
    </FadeIn>
  );
}

/* ---------------- Appearance ---------------- */

function Appearance() {
  const { t, mode, setMode, scale, setScale, saveScale } = usePrefs();
  const dark = mode === 'dark';
  return (
    <Group title={t('set.appearance')}>
      <Pressable onPress={() => setMode(dark ? 'light' : 'dark')} style={[s.between, { paddingVertical: 12 }]}>
        <View style={s.row}>
          <IconBubble icon={dark ? 'moon' : 'sunny'} />
          <View>
            <Text style={s.strong}>{t('set.darkMode')}</Text>
            <Text style={s.small}>{dark ? t('set.darkOn') : t('set.darkOff')}</Text>
          </View>
        </View>
        <ThemeSwitch on={dark} onToggle={() => setMode(dark ? 'light' : 'dark')} />
      </Pressable>
      <View style={[s.line, { marginVertical: 4 }]} />
      <View style={[s.between, { paddingTop: 12 }]}>
        <View style={s.row}>
          <IconBubble icon="text" />
          <Text style={s.strong}>{t('set.textSize')}</Text>
        </View>
        <Text style={[s.strong, { color: C.accent }]}>{Math.round(scale * 100)}%</Text>
      </View>
      <SizeSegment value={scale} onPick={saveScale} />
      <SizeSlider value={scale} onChange={setScale} onDone={saveScale} />
      <View style={{ backgroundColor: C.bg, borderRadius: 20, padding: 14, marginTop: 6, marginBottom: 10, borderWidth: 1, borderColor: C.line }}>
        <Text style={s.text}>{t('set.preview')}</Text>
      </View>
    </Group>
  );
}

/** Animated on/off switch with a sun/moon knob. */
function ThemeSwitch({ on, onToggle }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: on ? 1 : 0, friction: 7, tension: 90, useNativeDriver: false }).start();
  }, [on, v]);
  const bg = v.interpolate({ inputRange: [0, 1], outputRange: [C.line, C.accent] });
  const x = v.interpolate({ inputRange: [0, 1], outputRange: [3, 27] });
  const spin = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Pressable onPress={onToggle} accessibilityRole="switch" accessibilityState={{ checked: on }} hitSlop={8}>
      <Animated.View style={{ width: 56, height: 32, borderRadius: 16, backgroundColor: bg, justifyContent: 'center' }}>
        <Animated.View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x }, { rotate: spin }] }}>
          <Ionicons name={on ? 'moon' : 'sunny'} size={15} color={on ? colors.black : colors.heat.medium} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** Three text-size presets with a sliding highlight. */
function SizeSegment({ value, onPick }) {
  const { t } = usePrefs();
  const [w, setW] = useState(0);
  const index = SCALE_PRESETS.findIndex((p) => Math.abs(p.value - value) < 0.01);
  const pos = useRef(new Animated.Value(Math.max(0, index))).current;
  const vis = useRef(new Animated.Value(index >= 0 ? 1 : 0)).current;
  useEffect(() => {
    if (index >= 0) Animated.spring(pos, { toValue: index, friction: 8, tension: 90, useNativeDriver: NATIVE }).start();
    Animated.timing(vis, { toValue: index >= 0 ? 1 : 0, duration: 180, useNativeDriver: NATIVE }).start();
  }, [index, pos, vis]);
  const segW = w / SCALE_PRESETS.length;
  const translateX = pos.interpolate({ inputRange: [0, 2], outputRange: [0, segW * 2] });
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width - 8)}
      style={{ flexDirection: 'row', backgroundColor: C.bg, borderRadius: 999, padding: 4, marginTop: 12, borderWidth: 1, borderColor: C.line }}>
      {w > 0 && (
        <Animated.View style={{ position: 'absolute', top: 4, bottom: 4, left: 4, width: segW, borderRadius: 999, backgroundColor: C.accent, opacity: vis, transform: [{ translateX }] }} />
      )}
      {SCALE_PRESETS.map((p, i) => {
        const on = i === index;
        return (
          <Pressable key={p.key} onPress={() => onPick(p.value)} style={{ flex: 1, alignItems: 'center', paddingVertical: 9 }}>
            <RNText style={{ fontSize: 12 + i * 3, fontWeight: '800', color: on ? C.onAccent : C.muted }}>A</RNText>
            <RNText style={{ fontSize: 11, fontWeight: '700', color: on ? C.onAccent : C.muted, marginTop: 1 }}>{t(`set.${p.key}`)}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Volume-style slider: drag or tap anywhere on the bar. */
function SizeSlider({ value, onChange, onDone }) {
  const [w, setW] = useState(0);
  const wRef = useRef(0);
  const start = useRef(0);
  const last = useRef(value);
  const dragging = useRef(false);
  const cb = useRef({ onChange, onDone });
  cb.current = { onChange, onDone };

  const frac = (value - SCALE_MIN) / (SCALE_MAX - SCALE_MIN);
  const anim = useRef(new Animated.Value(frac)).current;
  useEffect(() => {
    if (dragging.current) anim.setValue(frac);
    else Animated.spring(anim, { toValue: frac, friction: 8, tension: 80, useNativeDriver: false }).start();
  }, [frac, anim]);

  const toValue = (x) => SCALE_MIN + Math.min(1, Math.max(0, x / (wRef.current || 1))) * (SCALE_MAX - SCALE_MIN);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      dragging.current = true;
      start.current = e.nativeEvent.locationX;
      last.current = toValue(start.current);
      cb.current.onChange(last.current);
    },
    onPanResponderMove: (_, g) => { last.current = toValue(start.current + g.dx); cb.current.onChange(last.current); },
    onPanResponderRelease: () => { dragging.current = false; cb.current.onDone(last.current); },
    onPanResponderTerminate: () => { dragging.current = false; cb.current.onDone(last.current); },
  })).current;

  const fill = anim.interpolate({ inputRange: [0, 1], outputRange: [0, w] });
  const knobX = anim.interpolate({ inputRange: [0, 1], outputRange: [-12, w - 12] });

  return (
    <View style={[s.row, { marginTop: 16, marginBottom: 6 }]}>
      <RNText style={{ color: C.muted, fontSize: 13, fontWeight: '800', width: 22 }}>A</RNText>
      <View style={{ flex: 1, height: 36, justifyContent: 'center' }}
        onLayout={(e) => { wRef.current = e.nativeEvent.layout.width; setW(e.nativeEvent.layout.width); }}
        {...pan.panHandlers}>
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
          <Animated.View style={{ height: 6, width: fill, backgroundColor: C.accent, borderRadius: 3 }} />
        </View>
        {w > 0 && SCALE_PRESETS.map((p) => (
          <View key={p.key} pointerEvents="none" style={{
            position: 'absolute', left: ((p.value - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * w - 2,
            width: 4, height: 4, borderRadius: 2, backgroundColor: C.card,
          }} />
        ))}
        {w > 0 && (
          <Animated.View pointerEvents="none" style={{
            position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: colors.white,
            borderWidth: 3, borderColor: C.accent, transform: [{ translateX: knobX }],
            ...Platform.select({ web: { boxShadow: '0 2px 6px ' + C.scrim }, default: { elevation: 4 } }),
          }} />
        )}
      </View>
      <RNText style={{ color: C.muted, fontSize: 22, fontWeight: '800', width: 26, textAlign: 'right' }}>A</RNText>
    </View>
  );
}

/* ---------------- Sub-pages ---------------- */

function SubHeader({ title, onBack }) {
  const { t } = usePrefs();
  return (
    <View style={{ paddingHorizontal: 10, paddingTop: 10 }}>
      <ScalePress onPress={onBack} scaleTo={0.9} style={[s.row, { alignSelf: 'flex-start', padding: 6 }]}>
        <Ionicons name="chevron-back" size={22} color={C.accent} />
        <Text style={[s.strong, { color: C.accent }]}>{t('set.back')}</Text>
      </ScalePress>
      <Text style={[s.title, { fontSize: 24, paddingHorizontal: 6, marginTop: 4 }]}>{title}</Text>
    </View>
  );
}

function LanguagePage({ onBack }) {
  const { t, lang, setLang } = usePrefs();
  return (
    <View>
      <SubHeader title={t('set.language')} onBack={onBack} />
      <Group>
        {LANGUAGES.map((l, i) => {
          const on = l.key === lang;
          return (
            <Pressable key={l.key} onPress={() => { smooth(); setLang(l.key); }}
              style={[s.between, { paddingVertical: 14 }, i < LANGUAGES.length - 1 && { borderBottomWidth: 1, borderBottomColor: C.line }]}>
              <View>
                <Text style={s.strong}>{l.native}</Text>
                <Text style={s.small}>{l.label}</Text>
              </View>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? C.accent : C.line, alignItems: 'center', justifyContent: 'center' }}>
                {on && <FadeIn from={0} duration={200}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: C.accent }} /></FadeIn>}
              </View>
            </Pressable>
          );
        })}
      </Group>
      <Text style={[s.small, { paddingHorizontal: 18 }]}>{t('set.langNote')}</Text>
    </View>
  );
}

function AboutPage({ onBack }) {
  const { t } = usePrefs();
  const steps = [
    { icon: 'document-text-outline', title: t('about.s1'), body: t('about.s1d') },
    { icon: 'shield-checkmark-outline', title: t('about.s2'), body: t('about.s2d') },
    { icon: 'megaphone-outline', title: t('about.s3'), body: t('about.s3d') },
  ];
  return (
    <View>
      <SubHeader title={t('set.about')} onBack={onBack} />
      <FadeIn style={[s.panel, { padding: 18, marginTop: 12 }]}>
        <Text style={[s.brand, { fontSize: 28 }]}>Ward<Text style={{ color: C.accent }}>Net</Text></Text>
        <Text style={[s.muted, { marginBottom: 10 }]}>{t('tagline')}</Text>
        <Text style={[s.text, { lineHeight: 22 }]}>{t('about.lead')}</Text>
      </FadeIn>
      <Group title={t('about.how')}>
        {steps.map((st, i) => (
          <FadeIn key={st.title} delay={120 + i * 90} style={{ flexDirection: 'row', paddingVertical: 10 }}>
            <View style={{ alignItems: 'center', marginRight: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={st.icon} size={19} color={C.onAccent} />
              </View>
              {i < steps.length - 1 && <View style={{ width: 2, flex: 1, minHeight: 16, backgroundColor: C.line, marginTop: 6 }} />}
            </View>
            <View style={{ flex: 1, paddingTop: 2 }}>
              <Text style={s.strong}>{i + 1}. {st.title}</Text>
              <Text style={[s.muted, { marginTop: 3 }]}>{st.body}</Text>
            </View>
          </FadeIn>
        ))}
      </Group>
      <InfoCard icon="lock-closed-outline" title={t('about.privacy')} body={t('about.privacyD')} />
      <InfoCard icon="warning-outline" title={t('about.note')} body={t('about.noteD')} />
      <Text style={[s.small, { textAlign: 'center', marginTop: 6 }]}>{t('about.version', { v: VERSION })}</Text>
    </View>
  );
}

/* ---------------- Building blocks ---------------- */

function Group({ title, children }) {
  return (
    <View style={{ marginTop: 14 }}>
      {!!title && <Text style={[s.small, { fontWeight: '800', letterSpacing: 0.6, paddingHorizontal: 18, marginBottom: 6 }]}>{title.toUpperCase()}</Text>}
      <View style={[s.panel, { paddingHorizontal: 14, marginTop: 0 }]}>{children}</View>
    </View>
  );
}

function Row({ icon, label, value, onPress, last = false }) {
  return (
    <ScalePress onPress={onPress} scaleTo={0.98}
      style={[s.between, { paddingVertical: 13 }, !last && { borderBottomWidth: 1, borderBottomColor: C.line }]}>
      <View style={s.row}>
        <IconBubble icon={icon} />
        <Text style={s.strong}>{label}</Text>
      </View>
      <View style={s.row}>
        {!!value && <Text style={[s.muted, { marginRight: 6 }]}>{value}</Text>}
        <Ionicons name="chevron-forward" size={17} color={C.muted} />
      </View>
    </ScalePress>
  );
}

function IconBubble({ icon }) {
  return (
    <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
      <Ionicons name={icon} size={17} color={C.accent} />
    </View>
  );
}

function InfoCard({ icon, title, body }) {
  return (
    <View style={[s.panel, { flexDirection: 'row', padding: 14, marginTop: 10 }]}>
      <Ionicons name={icon} size={20} color={C.accent} style={{ marginRight: 12, marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={s.strong}>{title}</Text>
        <Text style={[s.muted, { marginTop: 3 }]}>{body}</Text>
      </View>
    </View>
  );
}

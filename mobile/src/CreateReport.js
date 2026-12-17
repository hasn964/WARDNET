// Report creation in 3 big, simple screens: 1) where  2) who + what kind  3) what happened (+ optional photo)
import React, { useRef, useState, useEffect } from 'react';
import { Animated, Image, Platform, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from './styles';
import { AccentFill } from './ui';
import { radius } from './theme';
import { Text, TextInput } from './text';
import { usePrefs } from './prefs';
import { FadeIn, NATIVE, ScalePress, SlideIn, smooth } from './motion';

const PLATFORMS = [
  { key: 'telegram', icon: 'paper-plane', hint: '@username / t.me/…' },
  { key: 'whatsapp', icon: 'logo-whatsapp', hint: '+964 7xx xxx xxxx' },
  { key: 'instagram', icon: 'logo-instagram', hint: '@username' },
  { key: 'facebook', icon: 'logo-facebook', hint: 'facebook.com/…' },
  { key: 'website', icon: 'globe-outline', hint: 'https://suspicious-site.com' },
  { key: 'other', icon: 'ellipsis-horizontal-circle-outline', hint: '@account / +964… / https://…' },
];
const STEP_COUNT = 3;
const MIN_STORY = 20;
const blank = { platform: null, target: '', scamType: '', customType: '', story: '', photos: [] };

export default function CreateReport({ api, onDone }) {
  const { t } = usePrefs();
  const [f, setF] = useState(blank);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;

  const types = t('create.types');
  const otherType = types[types.length - 1];
  const set = (patch) => setF((old) => ({ ...old, ...patch }));
  const scamType = f.scamType === otherType ? f.customType.trim() : f.scamType;
  const platformInfo = PLATFORMS.find((p) => p.key === f.platform);

  function problem(at) {
    if (at === 0 && !f.platform) return t('create.errPlatform');
    if (at === 1 && f.target.trim().length < 3) return t('create.errTarget');
    if (at === 1 && scamType.length < 3) return t('create.errType');
    if (at === 2 && f.story.trim().length < MIN_STORY) return t('create.errStory', { n: MIN_STORY });
    return '';
  }
  function bump() {
    shake.setValue(0);
    Animated.sequence([10, -10, 6, -6, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 55, useNativeDriver: NATIVE }))).start();
  }
  function go(to) {
    if (to > step) {
      const p = problem(step);
      if (p) { setError(p); bump(); return; }
    }
    setError(''); setDir(to > step ? 1 : -1); setStep(to);
  }
  function reset() { setF(blank); setStep(0); setDir(-1); setError(''); setDone(false); }

  async function pick() {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: Math.max(1, 3 - f.photos.length), quality: 0.8,
      });
      if (!result.canceled) { smooth(); setF((old) => ({ ...old, photos: [...old.photos, ...result.assets].slice(0, 3) })); }
    } catch (e) { setError(e.message); }
  }

  async function submit() {
    for (let i = 0; i < 3; i++) { const p = problem(i); if (p) { setError(p); setDir(-1); setStep(i); return; } }
    setError(''); setBusy(true);
    try {
      const form = new FormData();
      form.append('platform', f.platform);
      form.append('target', f.target.trim());
      form.append('scam_type', scamType);
      form.append('description', f.story.trim());
      for (let i = 0; i < f.photos.length; i++) {
        const photo = f.photos[i];
        if (Platform.OS === 'web') {
          let browserFile = photo.file;
          if (!browserFile) {
            const response = await fetch(photo.uri); const blob = await response.blob();
            browserFile = new globalThis.File([blob], photo.fileName || `evidence_${i}.jpg`, { type: blob.type || 'image/jpeg' });
          }
          if (browserFile.size > 5 * 1024 * 1024) throw new Error(t('create.tooBig', { n: i + 1 }));
          form.append('screenshots', browserFile, browserFile.name);
        } else {
          const nativeFile = new File(photo.uri);
          if (nativeFile.size > 5 * 1024 * 1024) throw new Error(t('create.tooBig', { n: i + 1 }));
          form.append('screenshots', nativeFile, photo.fileName || `evidence_${i}.jpg`);
        }
      }
      await api('/api/reports/', { method: 'POST', body: form, multipart: true });
      setDone(true);
    } catch (e) { setError(e.message); bump(); } finally { setBusy(false); }
  }

  if (done) return <Success onView={() => { reset(); onDone(); }} onAnother={reset} />;

  const last = step === STEP_COUNT - 1;
  const ready = !problem(step);

  return (
    <View style={s.feed}>
      {/* Top: back + "Step 1 of 3" + 3 progress bars */}
      <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
        <View style={[s.between, { minHeight: 36 }]}>
          {step > 0
            ? <Pressable onPress={() => go(step - 1)} disabled={busy} hitSlop={10} style={s.row} accessibilityRole="button" accessibilityLabel={t('create.back')}>
                <Ionicons name="arrow-back" size={22} color={C.accent} />
                <Text style={{ color: C.accent, fontSize: 15, fontWeight: '700', marginLeft: 6 }}>{t('create.back')}</Text>
              </Pressable>
            : <View />}
          <Text style={s.small}>{t('create.stepOf', { n: step + 1, total: STEP_COUNT })}</Text>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 12 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, marginRight: i < 2 ? 6 : 0, backgroundColor: i <= step ? C.accent : C.line }} />
          ))}
        </View>
      </View>

      <Animated.View style={{ transform: [{ translateX: shake }], paddingHorizontal: 20, paddingTop: 24 }}>
        <SlideIn key={step} dir={dir}>
          {step === 0 && (
            <View>
              <Big>{t('create.whereTitle')}</Big>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, marginTop: 8 }}>
                {PLATFORMS.map((p) => {
                  const on = f.platform === p.key;
                  return (
                    <View key={p.key} style={{ width: '50%', padding: 6 }}>
                      <ScalePress scaleTo={0.94} accessibilityRole="button"
                        onPress={() => { set({ platform: p.key }); setError(''); setDir(1); setStep(1); }}
                        style={{ minHeight: 110, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.card, alignItems: 'center', justifyContent: 'center', padding: 12 }}>
                        <Ionicons name={p.icon} size={38} color={on ? C.accent : C.text} />
                        <Text style={{ color: C.text, fontSize: 16, fontWeight: '800', marginTop: 10 }}>{t(`platform.${p.key}`)}</Text>
                      </ScalePress>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {step === 1 && (
            <View>
              <Big>{t('create.whoTitle')}</Big>
              <Input value={f.target} onChangeText={(v) => set({ target: v })} placeholder={platformInfo?.hint || ''} big />
              <Text style={[s.muted, { marginLeft: 8, marginBottom: 6 }]}>{t('create.accountLabel', { platform: t(`platform.${f.platform}`) })}</Text>

              <Big style={{ marginTop: 26 }}>{t('create.scamKind')}</Big>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {types.map((v) => {
                  const on = f.scamType === v;
                  return (
                    <ScalePress key={v} scaleTo={0.94} accessibilityRole="button" onPress={() => set({ scamType: v })}
                      style={{ minHeight: 48, borderRadius: radius.pill, borderWidth: on ? 2 : 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.card, paddingHorizontal: 18, marginRight: 8, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                      {on && <Ionicons name="checkmark-circle" size={18} color={C.accent} style={{ marginRight: 6 }} />}
                      <Text style={{ color: on ? C.text : C.muted, fontSize: 15, fontWeight: '700' }}>{v}</Text>
                    </ScalePress>
                  );
                })}
              </View>
              {f.scamType === otherType && <Input value={f.customType} onChangeText={(v) => set({ customType: v })} placeholder={t('create.customType')} />}
            </View>
          )}

          {step === 2 && (
            <View>
              <Big>{t('create.storyTitle')}</Big>
              <Input value={f.story} onChangeText={(v) => set({ story: v })} placeholder={t('create.storyPh')} multiline big />
              <View style={[s.between, { marginHorizontal: 8, marginBottom: 4 }]}>
                <Text style={s.muted}>{t('create.noSecrets')}</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: f.story.trim().length >= MIN_STORY ? C.ok : C.muted }}>{f.story.trim().length}/{MIN_STORY}</Text>
              </View>

              {/* Optional photo */}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, flexWrap: 'wrap' }}>
                {f.photos.map((p, i) => (
                  <View key={p.uri + i} style={{ marginRight: 10, marginBottom: 8 }}>
                    <Image source={{ uri: p.uri }} style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: C.line }} />
                    <Pressable onPress={() => { smooth(); setF((old) => ({ ...old, photos: old.photos.filter((_, k) => k !== i) })); }} hitSlop={8}
                      accessibilityLabel="Remove" style={{ position: 'absolute', top: -6, right: -6, backgroundColor: C.scrimStrong, borderRadius: 12 }}>
                      <Ionicons name="close" size={18} color={C.onMedia} style={{ padding: 3 }} />
                    </Pressable>
                  </View>
                ))}
                {f.photos.length < 3 && (
                  <Pressable onPress={pick} accessibilityRole="button" style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: C.accent, borderStyle: 'dashed', paddingHorizontal: 20, marginBottom: 8 }}>
                    <Ionicons name="camera-outline" size={22} color={C.accent} />
                    <Text style={{ color: C.accent, fontSize: 15, fontWeight: '700', marginLeft: 8 }}>{t('create.photoBtn')}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </SlideIn>

        {!!error && <FadeIn key={error} from={6}><Text style={[s.warning, { marginHorizontal: 0, fontSize: 15 }]}>{error}</Text></FadeIn>}

        {/* One big button. Step 1 has none: tapping a platform moves on by itself. */}
        {step > 0 && (
          <ScalePress onPress={() => (last ? submit() : go(step + 1))} disabled={busy}
            style={[s.button, { minHeight: 60, justifyContent: 'center', marginTop: 20, opacity: busy ? 0.6 : ready ? 1 : 0.55 }]}>
            <AccentFill />
            <Text style={[s.buttonText, { fontSize: 18 }]}>{last ? (busy ? t('create.submitting') : t('create.submit')) : t('create.continue')}</Text>
            {!busy && <Ionicons name={last ? 'send' : 'arrow-forward'} size={20} color={C.onAccent} style={{ marginLeft: 10 }} />}
          </ScalePress>
        )}
      </Animated.View>
    </View>
  );
}

// Big question heading
function Big({ children, style }) {
  return <Text style={[{ color: C.text, fontSize: 28, fontWeight: '800', letterSpacing: -1, lineHeight: 34, marginBottom: 14 }, style]}>{children}</Text>;
}

function Input({ big, multiline, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <TextInput {...props} multiline={multiline} placeholderTextColor={C.muted} autoCorrect={false}
      autoCapitalize="none" maxFontSizeMultiplier={1.2}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={[s.input, { marginBottom: 8, minHeight: big ? 58 : 50, fontSize: big ? 17 : 15, paddingVertical: 12 },
        multiline && { minHeight: 170, textAlignVertical: 'top', borderRadius: radius.md, paddingTop: 16 }, focus && { borderColor: C.accent }]} />
  );
}

function Success({ onView, onAnother }) {
  const { t } = usePrefs();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: NATIVE }).start();
  }, [pop]);
  return (
    <View style={[s.feed, { alignItems: 'center', paddingHorizontal: 24, paddingTop: 60 }]}>
      <Animated.View style={{ transform: [{ scale: pop }], opacity: pop, width: 96, height: 96, borderRadius: 48, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.accent }}>
        <Ionicons name="checkmark" size={52} color={C.onAccent} />
      </Animated.View>
      <FadeIn delay={180} style={{ alignItems: 'center', width: '100%' }}>
        <Text style={[s.title, { fontSize: 22, marginTop: 22 }]}>{t('create.done')}</Text>
        <Text style={[s.muted, { textAlign: 'center', marginBottom: 20 }]}>{t('create.doneSub')}</Text>
        <ScalePress onPress={onView} style={[s.button, { alignSelf: 'stretch' }]}><AccentFill /><Text style={s.buttonText}>{t('create.viewMine')}</Text></ScalePress>
        <ScalePress onPress={onAnother} style={[s.button, s.outline, { alignSelf: 'stretch' }]}><Text style={[s.buttonText, s.outlineText]}>{t('create.another')}</Text></ScalePress>
      </FadeIn>
    </View>
  );
}

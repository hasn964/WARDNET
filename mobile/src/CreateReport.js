// Guided, step-by-step report creation
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, View } from 'react-native';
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
const STEP_COUNT = 5;
const MIN_STORY = 20;

const blank = {
  platform: null, target: '', scamType: '', customType: '',
  contact: null, asked: [], lost: null, amount: '', when: null, story: '', photos: [],
};

export default function CreateReport({ api, onDone }) {
  const { t, lang } = usePrefs();
  const [f, setF] = useState(blank);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;

  const types = t('create.types');
  const otherType = types[types.length - 1];
  const steps = t('create.steps');
  const set = (patch) => setF((old) => ({ ...old, ...patch }));
  const scamType = f.scamType === otherType ? f.customType.trim() : f.scamType;
  const platformInfo = PLATFORMS.find((p) => p.key === f.platform);
  const platformName = f.platform ? t(`platform.${f.platform}`) : '';

  function compose() {
    const lines = [f.story.trim(), ''];
    if (f.contact) lines.push(`${t('create.cContact')}: ${f.contact}`);
    if (f.asked.length) lines.push(`${t('create.cAsked')}: ${f.asked.join(lang === 'ar' ? '، ' : ', ')}`);
    if (f.lost != null) lines.push(`${t('create.cLost')}: ${f.lost ? `${t('create.yes')}${f.amount.trim() ? ` (${f.amount.trim()})` : ''}` : t('create.no')}`);
    if (f.when) lines.push(`${t('create.cWhen')}: ${f.when}`);
    return lines.join('\n').trim();
  }

  useEffect(() => {
    Animated.timing(progress, { toValue: (step + 1) / STEP_COUNT, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [step, progress]);

  function problem(at = step) {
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
      const p = problem();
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
      form.append('description', compose());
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

  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const last = step === STEP_COUNT - 1;

  return (
    <View style={s.feed}>
      {/* Header + progress */}
      <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
        <View style={s.between}>
          <Text style={[s.title, { fontSize: 20, marginBottom: 0 }]}>{t('newReport')}</Text>
          <Text style={s.small}>{t('create.stepOf', { n: step + 1, total: STEP_COUNT })}</Text>
        </View>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: C.line, marginTop: 12, overflow: 'hidden' }}>
          <Animated.View style={{ height: 4, borderRadius: 2, backgroundColor: C.accent, width }} />
        </View>
        <View style={[s.between, { marginTop: 8 }]}>
          {steps.map((label, i) => (
            <Pressable key={label} onPress={() => (i < step ? go(i) : null)} hitSlop={6}>
              <View style={s.row}>
                {i < step && <Ionicons name="checkmark" size={11} color={C.accent} style={{ marginRight: 3 }} />}
                <Text style={{ fontSize: 11, fontWeight: i === step ? '800' : '600', color: i === step ? C.text : i < step ? C.accent : C.muted }}>{label}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      <Animated.View style={{ transform: [{ translateX: shake }] }}>
        <SlideIn key={step} dir={dir}>
          {step === 0 && (
            <Section title={t('create.whereTitle')} subtitle={t('create.whereSub')}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
                {PLATFORMS.map((p) => {
                  const on = f.platform === p.key;
                  return (
                    <View key={p.key} style={{ width: '33.33%', padding: 5 }}>
                      <ScalePress scaleTo={0.93} onPress={() => { set({ platform: p.key }); setError(''); }}
                        style={[tileStyle(), on && { borderColor: C.accent, backgroundColor: C.accentSoft }]}>
                        <Ionicons name={p.icon} size={26} color={on ? C.text : C.muted} />
                        <Text numberOfLines={1} style={{ color: on ? C.text : C.muted, fontSize: 12, fontWeight: '700', marginTop: 8 }}>{t(`platform.${p.key}`)}</Text>
                        {on && <Ionicons name="checkmark-circle" size={16} color={C.accent} style={{ position: 'absolute', top: 6, right: 6 }} />}
                      </ScalePress>
                    </View>
                  );
                })}
              </View>
            </Section>
          )}

          {step === 1 && (
            <Section title={t('create.whoTitle')} subtitle={t('create.whoSub')}>
              <Label icon={platformInfo?.icon || 'person-outline'}>{t('create.accountLabel', { platform: platformName })}</Label>
              <Input value={f.target} onChangeText={(v) => set({ target: v })} placeholder={platformInfo?.hint || ''} />
              <Label icon="pricetag-outline">{t('create.scamKind')}</Label>
              <Chips values={types} selected={f.scamType} onSelect={(v) => { smooth(); set({ scamType: v }); }} />
              {f.scamType === otherType && (
                <FadeIn><Input value={f.customType} onChangeText={(v) => set({ customType: v })} placeholder={t('create.customType')} /></FadeIn>
              )}
            </Section>
          )}

          {step === 2 && (
            <Section title={t('create.storyTitle')} subtitle={t('create.storySub')}>
              <Label icon="chatbubbles-outline">{t('create.reach')}</Label>
              <Chips values={t('create.contacts')} selected={f.contact} onSelect={(v) => set({ contact: f.contact === v ? null : v })} />
              <Label icon="hand-left-outline">{t('create.asked')} <Text style={{ fontWeight: '500' }}>{t('create.chooseAll')}</Text></Label>
              <Chips values={t('create.askedList')} multi selected={f.asked}
                onSelect={(v) => set({ asked: f.asked.includes(v) ? f.asked.filter((x) => x !== v) : [...f.asked, v] })} />
              <Label icon="cash-outline">{t('create.lost')}</Label>
              <View style={{ flexDirection: 'row' }}>
                {[[t('create.no'), false], [t('create.yes'), true]].map(([label, val]) => (
                  <ScalePress key={String(val)} scaleTo={0.94} onPress={() => { smooth(); set({ lost: f.lost === val ? null : val }); }}
                    style={[segStyle(), f.lost === val && { backgroundColor: val ? C.accent : C.card, borderColor: C.accent }]}>
                    <Text style={{ color: f.lost === val ? (val ? C.onAccent : C.text) : C.muted, fontWeight: '700' }}>{label}</Text>
                  </ScalePress>
                ))}
              </View>
              {f.lost && <FadeIn><Input value={f.amount} onChangeText={(v) => set({ amount: v })} placeholder={t('create.amount')} /></FadeIn>}
              <Label icon="time-outline">{t('create.when')}</Label>
              <Chips values={t('create.whenList')} selected={f.when} onSelect={(v) => set({ when: f.when === v ? null : v })} />
              <Label icon="create-outline">{t('create.yourStory')}</Label>
              <Input value={f.story} onChangeText={(v) => set({ story: v })} multiline placeholder={t('create.storyPh')} />
              <View style={s.between}>
                <Text style={[s.small, { flex: 1 }]}>{t('create.noSecrets')}</Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: f.story.trim().length >= MIN_STORY ? C.accent : C.muted }}>
                  {f.story.trim().length}/{MIN_STORY}
                </Text>
              </View>
            </Section>
          )}

          {step === 3 && (
            <Section title={t('create.evidenceTitle')} subtitle={t('create.evidenceSub')}>
              <View style={{ flexDirection: 'row', marginHorizontal: -5 }}>
                {[0, 1, 2].map((i) => {
                  const p = f.photos[i];
                  return (
                    <View key={i} style={{ width: '33.33%', padding: 5 }}>
                      {p ? (
                        <FadeIn style={{ aspectRatio: 0.8 }}>
                          <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%', borderRadius: 14 }} />
                          <Pressable accessibilityLabel="Remove" hitSlop={8}
                            onPress={() => { smooth(); set({ photos: f.photos.filter((_, j) => j !== i) }); }}
                            style={{ position: 'absolute', top: 6, right: 6, backgroundColor: C.scrimStrong, borderRadius: 12 }}>
                            <Ionicons name="close" size={18} color={C.onMedia} style={{ padding: 3 }} />
                          </Pressable>
                        </FadeIn>
                      ) : (
                        <ScalePress scaleTo={0.94} onPress={pick} disabled={busy}
                          style={{ aspectRatio: 0.8, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}>
                          <Ionicons name="image-outline" size={26} color={C.muted} />
                          <Text style={[s.small, { marginTop: 6 }]}>{t('create.add')}</Text>
                        </ScalePress>
                      )}
                    </View>
                  );
                })}
              </View>
              <View style={[s.row, { marginTop: 12 }]}>
                <Ionicons name="lock-closed-outline" size={14} color={C.accent} />
                <Text style={[s.small, { marginLeft: 6, flex: 1 }]}>{t('create.private')}</Text>
              </View>
            </Section>
          )}

          {step === 4 && (
            <Section title={t('create.reviewTitle')} subtitle={t('create.reviewSub')}>
              <ReviewRow icon={platformInfo?.icon} label={t('create.rowPlatform')} value={platformName} onEdit={() => go(0)} />
              <ReviewRow icon="person-outline" label={t('create.rowScammer')} value={f.target.trim()} onEdit={() => go(1)} />
              <ReviewRow icon="pricetag-outline" label={t('create.rowType')} value={scamType} onEdit={() => go(1)} />
              <ReviewRow icon="images-outline" label={t('create.rowEvidence')} value={t('create.shots', { n: f.photos.length })} onEdit={() => go(3)} />
              <Pressable onPress={() => go(2)} style={{ backgroundColor: C.bg, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 12, marginTop: 6 }}>
                <View style={[s.between, { marginBottom: 6 }]}>
                  <Text style={s.label}>{t('create.description')}</Text>
                  <Ionicons name="create-outline" size={15} color={C.accent} />
                </View>
                <Text style={s.text}>{compose()}</Text>
              </Pressable>
            </Section>
          )}
        </SlideIn>

        {!!error && <FadeIn key={error} from={6}><Text style={s.warning}>{error}</Text></FadeIn>}

        <View style={{ flexDirection: 'row', paddingHorizontal: 14, marginTop: 6 }}>
          {step > 0 && (
            <ScalePress onPress={() => go(step - 1)} disabled={busy} style={[s.button, s.outline, { marginRight: 10, paddingHorizontal: 20 }]}>
              <Text style={[s.buttonText, s.outlineText]}>{t('create.back')}</Text>
            </ScalePress>
          )}
          <View style={{ flex: 1 }}>
            <ScalePress onPress={() => (last ? submit() : go(step + 1))} disabled={busy}
              style={[s.button, { flexDirection: 'row', justifyContent: 'center' }, busy && { opacity: 0.6 }]}>
              <AccentFill />
              <Text style={s.buttonText}>
                {last ? (busy ? t('create.submitting') : t('create.submit')) : step === 3 && !f.photos.length ? t('create.skip') : t('create.continue')}
              </Text>
              {!busy && <Ionicons name={last ? 'send' : 'arrow-forward'} size={16} color={C.onAccent} style={{ marginLeft: 8 }} />}
            </ScalePress>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

function Section({ title, subtitle, children }) {
  return (
    <View style={[s.panel, { marginTop: 14 }]}>
      <View style={s.panelContent}>
        <Text style={[s.title, { fontSize: 18 }]}>{title}</Text>
        <Text style={[s.muted, { marginBottom: 12 }]}>{subtitle}</Text>
        {children}
      </View>
    </View>
  );
}

function Label({ icon, children }) {
  return (
    <View style={[s.row, { marginTop: 14, marginBottom: 6 }]}>
      <Ionicons name={icon} size={14} color={C.accent} style={{ marginRight: 6 }} />
      <Text style={{ color: C.text, fontSize: 13, fontWeight: '700', flex: 1 }}>{children}</Text>
    </View>
  );
}

function Input({ multiline, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <TextInput {...props} multiline={multiline} placeholderTextColor={C.muted} autoCorrect={false}
      autoCapitalize="none" maxFontSizeMultiplier={1.2}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={[s.input, { marginBottom: 6, paddingVertical: 11 }, multiline && { minHeight: 130, textAlignVertical: 'top', borderRadius: radius.md }, focus && { borderColor: C.accent }]} />
  );
}

function Chips({ values, selected, onSelect, multi = false }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {values.map((v) => {
        const on = multi ? selected.includes(v) : selected === v;
        return (
          <ScalePress key={v} scaleTo={0.92} onPress={() => onSelect(v)}
            style={[s.chip, { marginBottom: 7, flexDirection: 'row', alignItems: 'center', paddingVertical: 7 }, on && s.chipSelected]}>
            {on && <Ionicons name="checkmark" size={13} color={C.onAccent} style={{ marginRight: 4 }} />}
            <Text style={[s.chipLabel, { fontSize: 12.5 }, on && s.chipLabelSelected]}>{v}</Text>
          </ScalePress>
        );
      })}
    </View>
  );
}

function ReviewRow({ icon, label, value, onEdit }) {
  return (
    <Pressable onPress={onEdit} style={[s.between, { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line }]}>
      <View style={[s.row, { flex: 1 }]}>
        <Ionicons name={icon || 'ellipse-outline'} size={17} color={C.muted} style={{ width: 26 }} />
        <Text style={s.muted}>{label}</Text>
      </View>
      <Text style={[s.strong, { maxWidth: '55%', textAlign: 'right' }]} numberOfLines={1}>{value || '—'}</Text>
      <Ionicons name="chevron-forward" size={15} color={C.muted} style={{ marginLeft: 6 }} />
    </Pressable>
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

// Functions (not constants) so they pick up the current dark/light colours
const tileStyle = () => ({
  aspectRatio: 1, borderRadius: radius.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.card,
  alignItems: 'center', justifyContent: 'center',
});
const segStyle = () => ({
  flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1,
  borderColor: C.line, backgroundColor: C.card, marginRight: 8,
});

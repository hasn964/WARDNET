// Phone verification, backed by Twilio Verify. WardNet's own "security checkpoint" look, two steps:
//   1. Number: one field (country chip + number); the button shows exactly where the code will go
//   2. Code: six boxes, with resend by SMS / call / WhatsApp after a countdown
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, withAlpha } from './styles';
import { radius } from './theme';
import { AccentFill } from './ui';
import { Text, TextInput } from './text';
import { usePrefs } from './prefs';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

// [ISO code, English name, dial code]. Iraq first: WardNet's main audience.
const COUNTRIES = [
  ['IQ', 'Iraq', '964'], ['SA', 'Saudi Arabia', '966'], ['AE', 'United Arab Emirates', '971'], ['KW', 'Kuwait', '965'],
  ['QA', 'Qatar', '974'], ['BH', 'Bahrain', '973'], ['OM', 'Oman', '968'], ['JO', 'Jordan', '962'],
  ['LB', 'Lebanon', '961'], ['SY', 'Syria', '963'], ['EG', 'Egypt', '20'], ['TR', 'Türkiye', '90'],
  ['IR', 'Iran', '98'], ['PS', 'Palestine', '970'], ['YE', 'Yemen', '967'], ['LY', 'Libya', '218'],
  ['TN', 'Tunisia', '216'], ['DZ', 'Algeria', '213'], ['MA', 'Morocco', '212'], ['SD', 'Sudan', '249'],
  ['US', 'United States', '1'], ['CA', 'Canada', '1'], ['GB', 'United Kingdom', '44'], ['DE', 'Germany', '49'],
  ['FR', 'France', '33'], ['SE', 'Sweden', '46'], ['NL', 'Netherlands', '31'], ['AU', 'Australia', '61'],
  ['IN', 'India', '91'], ['PK', 'Pakistan', '92'],
].map(([iso, name, dial]) => ({ iso, name, dial }));

const flag = (iso) => String.fromCodePoint(...[...iso].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));

// "770 123 4567" style grouping while typing (3-3-rest)
const groupDigits = (d) => [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');

// Back button on the left, two-segment progress on the right
function TopBar({ onBack, step }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 }}>
    <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back"
      style={{ width: 42, height: 42, borderRadius: radius.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="chevron-back" size={22} color={C.text} />
    </Pressable>
    <View style={{ flex: 1 }} />
    {!!step && [1, 2].map((n) => <View key={n} style={{ width: 28, height: 6, borderRadius: 3, marginLeft: 6, backgroundColor: n <= step ? C.accent : C.line }} />)}
  </View>;
}

function Hero({ icon, title, children }) {
  return <View style={{ marginBottom: 24 }}>
    <View style={{ width: 56, height: 56, borderRadius: radius.lg, backgroundColor: withAlpha(C.accent, 0.14), borderWidth: 1, borderColor: C.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
      <Ionicons name={icon} size={28} color={C.accent} />
    </View>
    <Text style={{ color: C.text, fontSize: 28, fontWeight: '800', letterSpacing: -1, lineHeight: 34, marginBottom: 8 }}>{title}</Text>
    <Text style={{ color: C.muted, fontSize: 15, lineHeight: 22 }}>{children}</Text>
  </View>;
}

function MainButton({ title, onPress, disabled, busy }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || busy}
    style={{ minHeight: 56, paddingHorizontal: 20, borderRadius: radius.md, backgroundColor: C.accent, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', opacity: disabled ? 0.45 : 1 }}>
    <AccentFill />
    {busy ? <ActivityIndicator color={C.onAccent} /> : <>
      <Text style={{ color: C.onAccent, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>{title}</Text>
      <Ionicons name="arrow-forward" size={19} color={C.onAccent} style={{ marginLeft: 10 }} />
    </>}
  </Pressable>;
}

function CountryPicker({ visible, onClose, onPick, selected }) {
  const { t } = usePrefs();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^\+/, '');
    return needle ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(needle) || c.dial.startsWith(needle) || c.iso.toLowerCase() === needle) : COUNTRIES;
  }, [q]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <TopBar onBack={onClose} />
      <Text style={{ color: C.text, fontSize: 24, fontWeight: '800', marginHorizontal: 20, marginBottom: 12 }}>{t('pv.chooseCountry')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line, borderRadius: radius.md, backgroundColor: C.inset }}>
        <Ionicons name="search" size={19} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('pv.searchCountry')} placeholderTextColor={C.muted}
          style={{ flex: 1, color: C.text, paddingVertical: 10, paddingHorizontal: 10 }} autoCorrect={false} />
      </View>
      <FlatList data={list} keyExtractor={(c) => c.iso} keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <Pressable onPress={() => { setQ(''); onPick(item); }}
          style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 20 }}>
          <Text style={{ fontSize: 24, marginRight: 14 }}>{flag(item.iso)}</Text>
          <Text style={{ flex: 1, color: C.text, fontSize: 16 }}>{item.name}</Text>
          <Text style={{ color: item.iso === selected ? C.accent : C.muted, fontSize: 15, fontWeight: item.iso === selected ? '700' : '400' }}>+{item.dial}</Text>
        </Pressable>} />
    </SafeAreaView>
  </Modal>;
}

// Six boxes over one invisible input
function CodeInput({ value, onChange, disabled, shake }) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(true);
  const x = shake.interpolate({ inputRange: [-1, 0, 1], outputRange: [-10, 0, 10] });
  useEffect(() => { const id = setTimeout(() => ref.current?.focus(), 350); return () => clearTimeout(id); }, []);
  return <Pressable onPress={() => ref.current?.focus()} accessibilityLabel="Verification code">
    <Animated.View style={{ flexDirection: 'row', direction: 'ltr', transform: [{ translateX: x }] }}>
      {Array.from({ length: CODE_LENGTH }).map((_, i) => {
        const active = focused && !disabled && i === Math.min(value.length, CODE_LENGTH - 1);
        return <View key={i} style={{
          flex: 1, height: 58, marginHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md,
          backgroundColor: value[i] ? withAlpha(C.accent, 0.12) : C.inset, borderWidth: active ? 2 : 1, borderColor: active || value[i] ? C.accent : C.line,
        }}>
          <Text style={{ fontSize: 24, fontWeight: '700', color: C.text }}>{value[i] || ''}</Text>
        </View>;
      })}
    </Animated.View>
    <TextInput ref={ref} value={value} editable={!disabled} maxLength={CODE_LENGTH}
      onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, CODE_LENGTH))}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" caretHidden
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, color: 'transparent' }} />
  </Pressable>;
}

const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

function ResendTile({ icon, label, onPress, ready }) {
  return <Pressable onPress={ready ? onPress : undefined} accessibilityRole="button" accessibilityState={{ disabled: !ready }}
    style={{ flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, marginHorizontal: 4, borderRadius: radius.md, borderWidth: 1, borderColor: ready ? C.accent : C.line, backgroundColor: C.card, opacity: ready ? 1 : 0.55 }}>
    <Ionicons name={icon} size={22} color={ready ? C.accent : C.muted} />
    <Text style={{ marginTop: 6, color: ready ? C.text : C.muted, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>{label}</Text>
  </Pressable>;
}

/**
 * Props:
 *  api(path, {method, body})  – request helper bound to the server URL
 *  initialPhone               – optional E.164 number to prefill
 *  onVerified(phone, token)   – called with the E.164 number and the phone_token from /phone/check/
 *  onCancel()                 – back from the first step
 */
export default function PhoneVerify({ api, initialPhone = '', onVerified, onCancel }) {
  const { t } = usePrefs();
  const [step, setStep] = useState('phone');
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [digits, setDigits] = useState('');
  const [picker, setPicker] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sentVia, setSentVia] = useState('sms');
  const shake = useRef(new Animated.Value(0)).current;

  // Prefill from an E.164 number
  useEffect(() => {
    if (!initialPhone.startsWith('+')) return;
    const raw = initialPhone.replace(/\D/g, '');
    const match = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => raw.startsWith(c.dial));
    if (match) { setCountry(match); setDigits(raw.slice(match.dial.length)); }
  }, [initialPhone]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const national = digits.replace(/^0+/, '');            // 0770… -> 770…
  const e164 = `+${country.dial}${national}`;
  const pretty = `+${country.dial} ${groupDigits(national)}`;
  const valid = national.length >= 6 && national.length <= 12;

  const doShake = () => {
    shake.setValue(0);
    Animated.sequence([1, -1, 1, -1, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 70, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }))).start();
  };

  const send = useCallback(async (channel) => {
    setError(''); setBusy(true);
    try {
      await api('/api/auth/phone/start/', { method: 'POST', body: { phone: e164, channel } });
      setSentVia(channel); setCooldown(RESEND_SECONDS); setCode(''); setStep('code');
    } catch (e) {
      setError(e.message);
      if (e.status === 429) setStep('code'); // a code was already sent recently: let them enter it
    } finally { setBusy(false); }
  }, [api, e164]);

  const check = useCallback(async (value) => {
    setError(''); setBusy(true);
    try {
      const res = await api('/api/auth/phone/check/', { method: 'POST', body: { phone: e164, code: value } });
      onVerified(e164, res.phone_token);
    } catch (e) {
      setError(e.message); setCode(''); doShake();
    } finally { setBusy(false); }
  }, [api, e164, onVerified]);

  const onCode = (v) => { setCode(v); if (v.length === CODE_LENGTH && !busy) check(v); };

  const goBack = () => {
    if (step === 'code') { setStep('phone'); setCode(''); setError(''); } else onCancel?.();
  };

  const column = { flexGrow: 1, width: '100%', maxWidth: 420, alignSelf: 'center', paddingHorizontal: 24, paddingBottom: 24 };

  return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar onBack={goBack} step={step === 'phone' ? 1 : 2} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={column}>
        {step === 'phone' ? <>
          <Hero icon="phone-portrait-outline" title={t('pv.title')}>{t('pv.intro')}</Hero>

          <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'stretch', borderWidth: 1, borderColor: valid ? C.accent : C.line, borderRadius: radius.md, backgroundColor: C.inset, overflow: 'hidden' }}>
            <Pressable onPress={() => setPicker(true)} accessibilityRole="button" accessibilityLabel={t('pv.chooseCountry')}
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, backgroundColor: C.card, borderRightWidth: 1, borderRightColor: C.line }}>
              <Text style={{ fontSize: 20, marginRight: 6 }}>{flag(country.iso)}</Text>
              <Text style={{ color: C.text, fontSize: 16, fontWeight: '700', marginRight: 4 }}>+{country.dial}</Text>
              <Ionicons name="chevron-down" size={14} color={C.muted} />
            </Pressable>
            <TextInput value={groupDigits(digits)} onChangeText={(v) => { setError(''); setDigits(v.replace(/\D/g, '').slice(0, 13)); }}
              placeholder={t('pv.phonePh')} placeholderTextColor={C.muted} keyboardType="phone-pad" autoFocus maxFontSizeMultiplier={1.2}
              textContentType="telephoneNumber" autoComplete="tel" returnKeyType="send" onSubmitEditing={() => valid && !busy && send('sms')}
              style={{ flex: 1, minWidth: 0, color: C.text, fontSize: 19, minHeight: 58, paddingHorizontal: 14 }} />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 12 }}>
            <Ionicons name="lock-closed-outline" size={15} color={C.muted} style={{ marginRight: 8, marginTop: 1 }} />
            <Text style={{ flex: 1, color: C.muted, fontSize: 13, lineHeight: 18 }}>{t('pv.carrier')}</Text>
          </View>
          {!!error && <Text style={{ color: C.danger, marginTop: 14 }}>{error}</Text>}
          <View style={{ flex: 1, minHeight: 28 }} />
          <MainButton title={valid ? t('pv.sendTo', { phone: pretty }) : t('pv.next')} disabled={!valid} busy={busy} onPress={() => send('sms')} />
        </> : <>
          <Hero icon="key-outline" title={t('pv.verifying')}>
            {t(sentVia === 'call' ? 'pv.sentCall' : sentVia === 'whatsapp' ? 'pv.sentWhatsapp' : 'pv.sentSms', { phone: pretty })}{' '}
            <Text style={{ color: C.accent, fontWeight: '700' }} onPress={goBack}>{t('pv.wrongNumber')}</Text>
          </Hero>

          <CodeInput value={code} onChange={onCode} disabled={busy} shake={shake} />
          <View style={{ minHeight: 44, justifyContent: 'center', marginTop: 8 }}>
            {busy ? <ActivityIndicator color={C.accent} />
              : <Text style={{ color: error ? C.danger : C.muted, textAlign: 'center', fontSize: 13 }}>{error || t('pv.enterCode', { n: CODE_LENGTH })}</Text>}
          </View>

          <Text style={{ color: C.muted, fontSize: 13, marginTop: 16, marginBottom: 10 }}>
            {cooldown > 0 ? t('pv.resendIn', { time: mmss(cooldown) }) : t('pv.noCode')}
          </Text>
          <View style={{ flexDirection: 'row', marginHorizontal: -4 }}>
            <ResendTile icon="chatbubble-ellipses-outline" label={t('pv.resendSms')} ready={cooldown <= 0 && !busy} onPress={() => send('sms')} />
            <ResendTile icon="call-outline" label={t('pv.callMe')} ready={cooldown <= 0 && !busy} onPress={() => send('call')} />
            <ResendTile icon="logo-whatsapp" label={t('pv.viaWhatsapp')} ready={cooldown <= 0 && !busy} onPress={() => send('whatsapp')} />
          </View>
        </>}
      </ScrollView>
      <CountryPicker visible={picker} selected={country.iso} onClose={() => setPicker(false)} onPick={(c) => { setCountry(c); setPicker(false); }} />
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

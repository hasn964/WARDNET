// Phone verification screens in the style of WhatsApp / Telegram, backed by Twilio Verify:
//   1. "Your phone": country + number, confirm dialog
//   2. "Verifying +964…": 6-digit code, resend by SMS / call / WhatsApp with a countdown
// Server contract (see app/main.py):
//   POST /api/auth/phone/start/  {phone, channel: 'sms'|'call'|'whatsapp'}  -> {status:'pending'}
//   POST /api/auth/phone/check/  {phone, code}                              -> {verified:true, phone_token}
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StatusBar, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C } from './styles';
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

function Header({ title, onBack, right }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 8 }}>
    <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back"
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="arrow-back" size={24} color={C.text} />
    </Pressable>
    <Text style={{ flex: 1, textAlign: 'center', color: C.accent, fontSize: 19, fontWeight: '700' }} numberOfLines={1}>{title}</Text>
    <View style={{ width: 44 }}>{right}</View>
  </View>;
}

function PillButton({ title, onPress, disabled, busy }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || busy}
    style={{
      alignSelf: 'center', minWidth: 140, height: 46, paddingHorizontal: 28, borderRadius: 999, overflow: 'hidden',
      alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1, flexDirection: 'row',
    }}>
    <AccentFill />
    {busy ? <ActivityIndicator color={C.onAccent} /> : <Text style={{ color: C.onAccent, fontSize: 15, fontWeight: '800' }}>{title}</Text>}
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
      <Header title={t('pv.chooseCountry')} onBack={onClose} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 6, borderBottomWidth: 2, borderBottomColor: C.accent }}>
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

// WhatsApp-style "Is this number correct?" sheet
function ConfirmNumber({ visible, number, onEdit, onOk }) {
  const { t } = usePrefs();
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onEdit}>
    <View style={{ flex: 1, backgroundColor: C.scrimStrong, justifyContent: 'center', padding: 28 }}>
      <View style={{ backgroundColor: C.card, borderRadius: 28, padding: 22, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: C.text, fontSize: 15, lineHeight: 22 }}>{t('pv.confirmIntro')}</Text>
        <Text style={{ color: C.text, fontSize: 20, fontWeight: '700', marginVertical: 12 }}>{number}</Text>
        <Text style={{ color: C.text, fontSize: 15, lineHeight: 22, opacity: 0.85 }}>{t('pv.confirmQ')}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 22 }}>
          <Pressable onPress={onEdit} style={{ padding: 10, marginRight: 8 }}><Text style={{ color: C.accent, fontWeight: '700', fontSize: 15 }}>{t('pv.edit')}</Text></Pressable>
          <Pressable onPress={onOk} style={{ padding: 10 }}><Text style={{ color: C.accent, fontWeight: '700', fontSize: 15 }}>{t('pv.ok')}</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

// Six underlined cells over one invisible input, like WhatsApp's code entry
function CodeInput({ value, onChange, disabled, shake }) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(true);
  const x = shake.interpolate({ inputRange: [-1, 0, 1], outputRange: [-10, 0, 10] });
  useEffect(() => { const id = setTimeout(() => ref.current?.focus(), 350); return () => clearTimeout(id); }, []);
  return <Pressable onPress={() => ref.current?.focus()} accessibilityLabel="Verification code">
    <Animated.View style={{ flexDirection: 'row', justifyContent: 'center', transform: [{ translateX: x }] }}>
      {Array.from({ length: CODE_LENGTH }).map((_, i) => {
        const active = focused && !disabled && i === Math.min(value.length, CODE_LENGTH - 1);
        return <View key={i} style={{
          width: 40, marginHorizontal: i === 2 ? 14 : 4, paddingBottom: 6, alignItems: 'center',
          borderBottomWidth: active ? 3 : 2, borderBottomColor: active ? C.accent : C.line,
        }}>
          <Text style={{ fontSize: 30, fontWeight: '600', color: C.text, height: 40, lineHeight: 40 }}>{value[i] || ''}</Text>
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

function ResendRow({ icon, label, seconds, onPress, disabled }) {
  const ready = seconds <= 0 && !disabled;
  return <Pressable onPress={ready ? onPress : undefined} accessibilityRole="button" accessibilityState={{ disabled: !ready }}
    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, opacity: ready ? 1 : 0.55 }}>
    <Ionicons name={icon} size={22} color={ready ? C.accent : C.muted} style={{ width: 34 }} />
    <Text style={{ flex: 1, color: ready ? C.accent : C.muted, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    {seconds > 0 && <Text style={{ color: C.muted, fontSize: 15 }}>{mmss(seconds)}</Text>}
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
  const [confirm, setConfirm] = useState(false);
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

  return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
    <StatusBar barStyle="light-content" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {step === 'phone' ? <>
        <Header title={t('pv.title')} onBack={goBack} />
        <View style={{ flex: 1, width: '100%', maxWidth: 420, alignSelf: 'center', paddingHorizontal: 28 }}>
          <Text style={{ color: C.text, textAlign: 'center', fontSize: 15, lineHeight: 22, marginTop: 14 }}>{t('pv.intro')}</Text>
          <Text style={{ color: C.accent, textAlign: 'center', fontSize: 15, marginTop: 4 }}>{t('pv.whatsMyNumber')}</Text>

          <Pressable onPress={() => setPicker(true)} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', marginTop: 30, paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: C.accent }}>
            <Text style={{ fontSize: 22, marginRight: 12 }}>{flag(country.iso)}</Text>
            <Text style={{ flex: 1, color: C.text, fontSize: 18, textAlign: 'center' }}>{country.name}</Text>
            <Ionicons name="caret-down" size={16} color={C.accent} />
          </Pressable>

          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            <View style={{ width: 84, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: C.accent, paddingBottom: 8, marginRight: 14 }}>
              <Text style={{ color: C.muted, fontSize: 20, marginRight: 4 }}>+</Text>
              <Text style={{ color: C.text, fontSize: 20 }}>{country.dial}</Text>
            </View>
            <TextInput value={groupDigits(digits)} onChangeText={(v) => { setError(''); setDigits(v.replace(/\D/g, '').slice(0, 13)); }}
              placeholder={t('pv.phonePh')} placeholderTextColor={C.muted} keyboardType="phone-pad" autoFocus maxFontSizeMultiplier={1.2}
              textContentType="telephoneNumber" autoComplete="tel" returnKeyType="next" onSubmitEditing={() => valid && setConfirm(true)}
              style={{ flex: 1, color: C.text, fontSize: 20, letterSpacing: 0.5, paddingVertical: 0, paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: C.accent }} />
          </View>

          <Text style={{ color: C.muted, textAlign: 'center', fontSize: 13, marginTop: 16 }}>{t('pv.carrier')}</Text>
          {!!error && <Text style={{ color: C.danger, textAlign: 'center', marginTop: 14 }}>{error}</Text>}
          <View style={{ flex: 1 }} />
          <View style={{ paddingBottom: 24 }}>
            <PillButton title={t('pv.next')} disabled={!valid} busy={busy} onPress={() => setConfirm(true)} />
          </View>
        </View>
        <CountryPicker visible={picker} selected={country.iso} onClose={() => setPicker(false)} onPick={(c) => { setCountry(c); setPicker(false); }} />
        <ConfirmNumber visible={confirm} number={pretty} onEdit={() => setConfirm(false)} onOk={() => { setConfirm(false); send('sms'); }} />
      </> : <>
        <Header title={t('pv.verifying', { phone: pretty })} onBack={goBack} />
        <View style={{ flex: 1, width: '100%', maxWidth: 420, alignSelf: 'center', paddingHorizontal: 24 }}>
          <Text style={{ color: C.text, textAlign: 'center', fontSize: 15, lineHeight: 22, marginTop: 14 }}>
            {t(sentVia === 'call' ? 'pv.sentCall' : sentVia === 'whatsapp' ? 'pv.sentWhatsapp' : 'pv.sentSms', { phone: pretty })}{' '}
            <Text style={{ color: C.accent }} onPress={goBack}>{t('pv.wrongNumber')}</Text>
          </Text>

          <View style={{ marginTop: 34, minHeight: 90 }}>
            <CodeInput value={code} onChange={onCode} disabled={busy} shake={shake} />
            <Text style={{ color: C.muted, textAlign: 'center', fontSize: 13, marginTop: 12 }}>{t('pv.enterCode', { n: CODE_LENGTH })}</Text>
          </View>

          <View style={{ height: 40, justifyContent: 'center' }}>
            {busy ? <ActivityIndicator color={C.accent} />
              : !!error && <Text style={{ color: C.danger, textAlign: 'center' }}>{error}</Text>}
          </View>

          <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: C.line }}>
            <ResendRow icon="chatbubble-ellipses-outline" label={t('pv.resendSms')} seconds={cooldown} disabled={busy} onPress={() => send('sms')} />
            <View style={{ height: 1, backgroundColor: C.line }} />
            <ResendRow icon="call-outline" label={t('pv.callMe')} seconds={cooldown} disabled={busy} onPress={() => send('call')} />
            <View style={{ height: 1, backgroundColor: C.line }} />
            <ResendRow icon="logo-whatsapp" label={t('pv.viaWhatsapp')} seconds={cooldown} disabled={busy} onPress={() => send('whatsapp')} />
          </View>
        </View>
      </>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

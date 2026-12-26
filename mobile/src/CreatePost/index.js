// New post: a card on the feed opens a full-screen editor. Step 1 writes, step 2 previews and publishes.
// All content lives here, so moving between the steps keeps it.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from '../styles';
import { radius } from '../theme';
import { Text, TextInput } from '../text';
import { usePrefs } from '../prefs';
import { AccentFill } from '../ui';
import { Avatar } from '../Settings';
import { appendMedia, LocalVideo, pickMedia } from './media';
import { DetailTags } from './PostDetails';
import { FeelingSheet, PeopleSheet, StickerSheet, TextSheet } from './Sheets';

const MAX_TEXT = 2000;
const EMPTY = { text: '', media: [], people: [], location: null, feeling: null, music: null, sticker: null };
const OPTIONS = [
  { key: 'music', icon: 'musical-notes-outline' },
  { key: 'people', icon: 'people-outline' },
  { key: 'location', icon: 'location-outline' },
  { key: 'feeling', icon: 'happy-outline' },
];
const TOOLS = [
  { key: 'photo', icon: 'image-outline' },
  { key: 'gif', icon: 'film-outline' },
  { key: 'sticker', icon: 'pricetag-outline' },
  { key: 'video', icon: 'videocam-outline' },
];

// Kept outside the component so an unfinished post survives being sent back to the login screen.
let kept = null;

export default function CreatePost({ api, user, avatar, onPosted, onReport }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const align = rtl ? 'right' : 'left';

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('edit'); // 'edit' | 'preview'
  const [sheet, setSheet] = useState(null); // 'music' | 'people' | 'location' | 'feeling' | 'sticker'
  const [draft, setDraft] = useState(() => (kept?.userId === user.id ? kept.draft : EMPTY));
  useEffect(() => { kept = { userId: user.id, draft }; }, [user.id, draft]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const canNext = !!(draft.text.trim() || draft.media.length || draft.sticker);
  const unsaved = canNext || !!(draft.people.length || draft.location || draft.feeling || draft.music);

  const reset = () => { setDraft(EMPTY); setStep('edit'); setSheet(null); setError(''); setOpen(false); };
  const askDiscard = (then) => {
    if (!unsaved) { then(); return; }
    if (Platform.OS === 'web') { if (window.confirm(t('cp.discardQ'))) then(); return; }
    Alert.alert(t('cp.discardQ'), t('cp.discardSub'), [
      { text: t('cp.keep'), style: 'cancel' },
      { text: t('cp.discard'), style: 'destructive', onPress: then },
    ]);
  };
  // the Android back button walks back one level at a time
  const goBack = () => {
    if (busy) return;
    if (sheet) setSheet(null);
    else if (step === 'preview') { setStep('edit'); setError(''); }
    else askDiscard(reset);
  };

  const tool = async (key) => {
    setError('');
    if (key === 'sticker') { setSheet('sticker'); return; }
    try {
      const { items, errorKey } = await pickMedia(key, draft.media);
      if (errorKey) setError(t(errorKey));
      else if (items.length) setDraft((d) => ({ ...d, media: [...d.media, ...items] }));
    } catch (e) { setError(e.message); }
  };

  const publish = async () => {
    setBusy(true); setError('');
    try {
      const { text, media, people, location, feeling, music, sticker } = draft;
      const form = new FormData();
      form.append('body', text.trim());
      form.append('meta', JSON.stringify({ location, feeling, music, sticker, people: people.map((p) => p.id) }));
      await appendMedia(form, media);
      const post = await api('/api/posts/compose/', { method: 'POST', multipart: true, body: form });
      reset(); onPosted(post);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const header = <View style={{ flexDirection: row, alignItems: 'center', height: 56, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <Pressable onPress={goBack} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(step === 'edit' ? 'cp.close' : 'create.back')}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={step === 'edit' ? 'close' : rtl ? 'arrow-forward' : 'arrow-back'} size={24} color={C.text} />
    </Pressable>
    <Text style={{ flex: 1, textAlign: 'center', color: C.text, fontSize: 17, fontWeight: '800' }}>{t(step === 'edit' ? 'cp.title' : 'cp.preview')}</Text>
    <View style={{ width: 44 }} />
  </View>;

  const author = <View style={{ flexDirection: row, alignItems: 'center' }}>
    <Avatar uri={avatar} name={user.username} size={46} />
    <Text style={[s.strong, { flex: 1, fontSize: 16, marginHorizontal: 12, textAlign: align }]} numberOfLines={1}>{user.username}</Text>
  </View>;

  const attachments = (editable) => <>
    {!!draft.sticker && <View style={{ alignSelf: rtl ? 'flex-end' : 'flex-start', marginTop: 8, flexDirection: row }}>
      <Text style={{ fontSize: 56, lineHeight: 70 }}>{draft.sticker}</Text>
      {editable && <Ionicons name="close-circle" size={20} color={C.muted} onPress={() => set({ sticker: null })} accessibilityLabel={t('cp.remove')} />}
    </View>}
    {draft.media.map((m) => <View key={m.key} style={{ marginTop: 10 }}>
      {m.kind === 'video' ? <LocalVideo uri={m.asset.uri} t={t} />
        : <Image source={{ uri: m.asset.uri }} resizeMode="cover"
          style={{ width: '100%', aspectRatio: Math.max(0.8, Math.min(1.9, m.asset.width / m.asset.height || 1)), borderRadius: radius.md, backgroundColor: C.inset }} />}
      {editable && <Pressable onPress={() => set({ media: draft.media.filter((x) => x.key !== m.key) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('cp.remove')}
        style={{ position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: C.scrimStrong, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={18} color={C.onMedia} />
      </Pressable>}
    </View>)}
  </>;

  const errorBox = !!error && <Text style={[s.warning, { textAlign: align }]}>{error}</Text>;
  const column = { width: '100%', maxWidth: 600, alignSelf: 'center' };

  return <>
    <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={{ flexDirection: row, alignItems: 'center', padding: 14, backgroundColor: C.card, borderBottomWidth: 6, borderBottomColor: C.line }}>
      <Avatar uri={avatar} name={user.username} size={44} />
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text style={[s.strong, { fontSize: 15, textAlign: align }]}>{t('soc.compose')}</Text>
        <Text style={[s.muted, { textAlign: align }]} numberOfLines={1}>{t('soc.composeSub')}</Text>
      </View>
      <Ionicons name="create-outline" size={22} color={C.accent} />
    </Pressable>

    <Modal visible={open} animationType="slide" onRequestClose={goBack}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
            <View style={[column, { flex: 1 }]}>
              {header}
              {step === 'edit' ? <>
                <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 16 }}>
                  {author}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginTop: 14 }}
                    contentContainerStyle={{ flexGrow: 1, flexDirection: row }}>
                    {OPTIONS.map((o) => {
                      const on = o.key === 'people' ? draft.people.length > 0 : !!draft[o.key];
                      return <Pressable key={o.key} onPress={() => setSheet(o.key)} accessibilityRole="button"
                        style={[s.chip, { flexDirection: row, alignItems: 'center', marginRight: 0, marginEnd: 8 }, on && { borderColor: C.accent, backgroundColor: C.accentSoft }]}>
                        <Ionicons name={o.icon} size={17} color={C.accent} />
                        <Text style={{ color: C.text, fontSize: 13, fontWeight: '700', marginHorizontal: 6 }}>{t(`cp.${o.key}`)}</Text>
                      </Pressable>;
                    })}
                  </ScrollView>
                  <DetailTags details={draft} t={t} rtl={rtl} onRemove={(k) => set({ [k]: k === 'people' ? [] : null })} />
                  <TextInput value={draft.text} onChangeText={(text) => set({ text })} multiline autoFocus maxLength={MAX_TEXT}
                    placeholder={t('cp.placeholder')} placeholderTextColor={C.muted}
                    style={{ flexGrow: 1, minHeight: draft.media.length ? 70 : 160, color: C.text, fontSize: 19, textAlignVertical: 'top', textAlign: align, writingDirection: rtl ? 'rtl' : 'ltr', paddingVertical: 12,
                      ...Platform.select({ web: { outlineStyle: 'none' }, default: {} }) }} />
                  {attachments(true)}
                </ScrollView>
                {errorBox}
                <View style={{ flexDirection: row, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card }}>
                  {TOOLS.map((x) => <Pressable key={x.key} onPress={() => tool(x.key)} accessibilityRole="button" accessibilityLabel={t(`cp.${x.key}`)}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                    <Ionicons name={x.icon} size={23} color={C.accent} />
                    <Text numberOfLines={1} style={{ color: C.muted, fontSize: 10, marginTop: 2 }}>{t(`cp.${x.key}`)}</Text>
                  </Pressable>)}
                  <Pressable onPress={() => { setError(''); setStep('preview'); }} disabled={!canNext} accessibilityRole="button" accessibilityState={{ disabled: !canNext }}
                    style={[s.button, { marginTop: 0, marginStart: 8, minHeight: 44, paddingHorizontal: 20, justifyContent: 'center', opacity: canNext ? 1 : 0.4 }]}>
                    <AccentFill />
                    <Text style={s.buttonText}>{t('cp.next')}</Text>
                  </Pressable>
                </View>
              </> : <>
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 16 }}>
                  <View style={[s.post, { padding: 14 }]}>
                    {author}
                    <DetailTags details={draft} t={t} rtl={rtl} />
                    {!!draft.text.trim() && <Text style={[s.text, { marginTop: 10, fontSize: 15, lineHeight: 22, textAlign: align }]}>{draft.text.trim()}</Text>}
                    {attachments(false)}
                  </View>
                  <Text style={[s.muted, { marginHorizontal: 18, textAlign: align }]}>{t('soc.public')}</Text>
                  {!!onReport && <Pressable onPress={() => askDiscard(() => { reset(); onReport(); })} accessibilityRole="button"
                    style={{ flexDirection: row, alignItems: 'center', paddingHorizontal: 18, paddingTop: 16 }}>
                    <Ionicons name="flag-outline" size={16} color={C.accent} />
                    <Text style={{ color: C.accent, fontWeight: '700', fontSize: 13, marginHorizontal: 6 }}>{t('soc.reportInstead')}</Text>
                  </Pressable>}
                </ScrollView>
                {errorBox}
                <View style={{ padding: 16 }}>
                  <Pressable onPress={publish} disabled={busy} accessibilityRole="button" style={[s.button, { marginTop: 0, justifyContent: 'center', opacity: busy ? 0.6 : 1 }]}>
                    <AccentFill />
                    {busy ? <ActivityIndicator color={C.onAccent} /> : <Text style={[s.buttonText, { fontSize: 16 }]}>{t('soc.publish')}</Text>}
                  </Pressable>
                </View>
              </>}
            </View>

            {sheet === 'people' && <PeopleSheet api={api} t={t} rtl={rtl} selected={draft.people} onClose={() => setSheet(null)}
              onToggle={(p) => setDraft((d) => ({ ...d, people: d.people.some((x) => x.id === p.id) ? d.people.filter((x) => x.id !== p.id) : [...d.people, p].slice(0, 10) }))} />}
            {(sheet === 'location' || sheet === 'music') && <TextSheet key={sheet} t={t} rtl={rtl} title={t(`cp.${sheet}`)} value={draft[sheet]}
              placeholder={t(`cp.${sheet}Ph`)} hint={t(`cp.${sheet}Hint`)} onSave={(v) => { set({ [sheet]: v }); setSheet(null); }} />}
            {sheet === 'feeling' && <FeelingSheet t={t} rtl={rtl} value={draft.feeling} onClose={() => setSheet(null)} onPick={(v) => { set({ feeling: v }); setSheet(null); }} />}
            {sheet === 'sticker' && <StickerSheet t={t} rtl={rtl} value={draft.sticker} onClose={() => setSheet(null)} onPick={(v) => { set({ sticker: v }); setSheet(null); }} />}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  </>;
}

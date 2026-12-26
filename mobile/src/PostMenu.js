// The three-dots menu of a post: save, copy, share, follow, profile, edit, delete, hide, report.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from './styles';
import { radius } from './theme';
import { Text, TextInput } from './text';
import { usePrefs } from './prefs';
import { AccentFill } from './ui';

// expo-clipboard has native code, so an app build made before it was added does not have it.
let clipboard = null;
try { clipboard = require('expo-clipboard'); } catch { clipboard = null; }

const REASONS = ['spam', 'scam', 'abuse', 'false', 'other'];

function ask(t, question, okLabel, onOk) {
  if (Platform.OS === 'web') { if (window.confirm(question)) onOk(); return; }
  Alert.alert(question, undefined, [{ text: t('soc.cancel'), style: 'cancel' }, { text: okLabel, style: 'destructive', onPress: onOk }]);
}

export default function PostMenu({ post, api, onClose, onShare, onOpenUser, onPatch, onRemoved }) {
  const { t, lang } = usePrefs();
  const rtl = lang === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const align = rtl ? 'right' : 'left';
  const official = post.kind === 'OFFICIAL';
  const mine = post.is_mine;
  const [view, setView] = useState('menu'); // 'menu' | 'edit' | 'report' | 'note'
  const [note, setNote] = useState('');
  const [text, setText] = useState(post.body);
  const [following, setFollowing] = useState(null); // null = not known yet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (official || mine) return;
    api(`/api/users/${post.author.id}/`).then((c) => setFollowing(c.is_following)).catch(() => {});
  }, [api, official, mine, post.author.id]);

  const run = async (work) => {
    setBusy(true); setError('');
    try { await work(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const say = (key) => { setNote(t(key)); setView('note'); };

  const save = () => run(async () => {
    const res = await api(`/api/posts/${post.id}/save/`, { method: post.saved_by_me ? 'DELETE' : 'POST' });
    onPatch(post.id, { saved_by_me: res.saved }); onClose();
  });
  const copy = () => run(async () => {
    if (clipboard) await clipboard.setStringAsync(post.body);
    else if (Platform.OS === 'web') await navigator.clipboard.writeText(post.body);
    else { say('pm.copyNeedsUpdate'); return; }
    say('pm.copied');
  });
  const follow = () => run(async () => {
    const card = await api(`/api/users/${post.author.id}/follow/`, { method: following ? 'DELETE' : 'POST' });
    setFollowing(card.is_following); onClose();
  });
  const saveEdit = () => run(async () => {
    const res = await api(`/api/posts/${post.id}/`, { method: 'PATCH', body: { body: text.trim() } });
    onPatch(post.id, { body: res.body, edited: true }); onClose();
  });
  const remove = () => ask(t, t('soc.deleteQ'), t('soc.delete'), () => run(async () => {
    await api(`/api/posts/${post.id}/`, { method: 'DELETE' }); onClose(); onRemoved(post.id);
  }));
  const hide = () => ask(t, t('pm.hideQ'), t('pm.hide'), () => run(async () => {
    await api(`/api/posts/${post.id}/hide/`, { method: 'POST' }); onClose(); onRemoved(post.id);
  }));
  const report = (reason) => run(async () => {
    await api(`/api/posts/${post.id}/report/`, { method: 'POST', body: { reason } });
    say('pm.reported');
  });

  const item = (icon, label, onPress, danger) => <Pressable key={label} onPress={onPress} disabled={busy} accessibilityRole="button"
    style={{ flexDirection: row, alignItems: 'center', paddingVertical: 13 }}>
    <Ionicons name={icon} size={21} color={danger ? C.danger : C.text} />
    <Text style={{ flex: 1, color: danger ? C.danger : C.text, fontSize: 15, fontWeight: '600', marginHorizontal: 14, textAlign: align }}>{label}</Text>
  </Pressable>;

  const items = [
    item(post.saved_by_me ? 'bookmark' : 'bookmark-outline', t(post.saved_by_me ? 'pm.unsave' : 'pm.save'), save),
    !!post.body && item('copy-outline', t('pm.copy'), copy),
    item('share-social-outline', t('feed.share'), () => { onClose(); onShare(); }),
    !official && !mine && following !== null && item(following ? 'person-remove-outline' : 'person-add-outline', t(following ? 'pm.unfollow' : 'pm.follow', { name: post.author.username }), follow),
    !official && item('person-circle-outline', t('pm.profile'), () => { onClose(); onOpenUser(post.author.id); }),
    !official && mine && item('create-outline', t('pm.edit'), () => setView('edit')),
    !official && !mine && item('eye-off-outline', t('pm.hide'), hide),
    !official && !mine && item('flag-outline', t('pm.report'), () => setView('report'), true),
    post.can_delete && item('trash-outline', t('soc.delete'), remove, true),
  ];

  return <Modal visible transparent animationType="slide" onRequestClose={() => (view === 'menu' || view === 'note' ? onClose() : setView('menu'))}>
    <SafeAreaProvider>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <Pressable onPress={onClose} accessibilityLabel={t('soc.cancel')} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrimStrong }} />
        <SafeAreaView edges={['bottom']} style={{ width: '100%', maxWidth: 600, maxHeight: '90%', alignSelf: 'center', backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: C.line }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 8 }} />
            {view === 'menu' && items}
            {view === 'report' && <>
              <Text style={[s.title, { textAlign: align }]}>{t('pm.reportQ')}</Text>
              {REASONS.map((r) => item('flag-outline', t(`pm.reason.${r}`), () => report(r)))}
            </>}
            {view === 'edit' && <>
              <Text style={[s.title, { textAlign: align }]}>{t('pm.edit')}</Text>
              <TextInput value={text} onChangeText={setText} multiline autoFocus maxLength={2000} style={[s.input, s.area, { minHeight: 120, textAlign: align }]} />
              <Pressable onPress={saveEdit} disabled={busy || !text.trim()} accessibilityRole="button"
                style={[s.button, { justifyContent: 'center', borderRadius: radius.md, opacity: busy || !text.trim() ? 0.45 : 1 }]}>
                <AccentFill />
                <Text style={s.buttonText}>{t('pm.saveEdit')}</Text>
              </Pressable>
            </>}
            {view === 'note' && <View style={{ alignItems: 'center', padding: 16 }}>
              <Ionicons name="checkmark-circle-outline" size={40} color={C.accent} />
              <Text style={[s.text, { textAlign: 'center', marginTop: 10, marginBottom: 14 }]}>{note}</Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button"><Text style={{ color: C.accent, fontWeight: '800' }}>{t('cp.done')}</Text></Pressable>
            </View>}
            {busy && <ActivityIndicator color={C.accent} />}
            {!!error && <Text style={[s.warning, { marginHorizontal: 0, textAlign: align }]}>{error}</Text>}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </SafeAreaProvider>
  </Modal>;
}

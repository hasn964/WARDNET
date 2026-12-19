// Instagram-style like + comments for a VERIFIED report: heart, comment count, and a comments sheet.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from './styles';
import { Text, TextInput } from './text';
import { NATIVE, ScalePress } from './motion';
import { usePrefs } from './prefs';
import { UserAvatar, confirmAction, timeAgo } from './Social';

/** Heart + comment buttons with live counts. `item` needs id, likes, liked, comments (see Explore normalize). */
export function ReportEngage({ item, api }) {
  const { t } = usePrefs();
  const [liked, setLiked] = useState(!!item.liked);
  const [likes, setLikes] = useState(item.likes || 0);
  const [comments, setComments] = useState(item.comments || 0);
  const [open, setOpen] = useState(false);
  const isPost = item.kind === 'post'; // member post vs verified report
  const base = isPost ? `/api/posts/${item.id}` : `/api/feed/${item.id}`;

  const toggleLike = async () => {
    const next = !liked;
    setLiked(next); setLikes((n) => Math.max(0, n + (next ? 1 : -1))); // instant, like Instagram
    try {
      const res = await api(`${base}/like/`, { method: next ? 'POST' : 'DELETE' });
      setLiked(res.liked); setLikes(res.likes_count);
    } catch { setLiked(!next); setLikes((n) => Math.max(0, n + (next ? -1 : 1))); }
  };

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ScalePress onPress={toggleLike} scaleTo={0.8} accessibilityLabel={t('soc.like')} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 18 }}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={26} color={liked ? C.danger : C.text} />
          {likes > 0 && <Text style={{ color: C.text, fontWeight: '700', marginLeft: 6, fontSize: 14 }}>{likes}</Text>}
        </ScalePress>
        <ScalePress onPress={() => setOpen(true)} scaleTo={0.85} accessibilityLabel={t('soc.comments')} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="chatbubble-outline" size={24} color={C.text} />
          {comments > 0 && <Text style={{ color: C.text, fontWeight: '700', marginLeft: 6, fontSize: 14 }}>{comments}</Text>}
        </ScalePress>
      </View>
      {open && <CommentsSheet api={api} listUrl={`${base}/comments/`} deleteUrl={(c) => (isPost ? `/api/comments/${c.id}/` : `/api/feed/comments/${c.id}/`)}
        onClose={() => setOpen(false)} onCount={(d) => setComments((n) => Math.max(0, n + d))} />}
    </>
  );
}

/** Instagram-style comments bottom sheet, shared by Explore reports and Home posts/alerts.
 *  listUrl: GET/POST endpoint; deleteUrl(comment): DELETE endpoint; onCount(+1/-1) keeps the caller's counter in sync. */
export function CommentsSheet({ api, listUrl, deleteUrl, onClose, onCount }) {
  const { t } = usePrefs();
  const [items, setItems] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api(listUrl).then(setItems).catch((e) => { setItems([]); setError(e.message); });
  }, [api, listUrl]);

  const send = async () => {
    setBusy(true); setError('');
    try {
      const c = await api(listUrl, { method: 'POST', body: { body: text.trim() } });
      setItems((v) => [...(v || []), c]); setText(''); onCount(1);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = (c) => confirmAction(t('soc.deleteC'), t('soc.delete'), async () => {
    try { await api(deleteUrl(c), { method: 'DELETE' }); setItems((v) => v.filter((x) => x.id !== c.id)); onCount(-1); } catch (e) { /* ignore */ }
  });

  // Half-screen bottom sheet: dimmed backdrop (tap to close), grab handle, slides up from the bottom.
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const HALF = Math.round(height * 0.55);
  const FULL = Math.round(height - insets.top - 6);   // "cover all the window"
  const sheetH = useRef(new Animated.Value(HALF)).current; // current sheet height (JS-driven, it is a layout value)
  const cur = useRef(HALF);                                 // numeric copy of sheetH
  const slide = useRef(new Animated.Value(0)).current;      // 0 = hidden, 1 = open
  const [kb, setKb] = useState(0);

  useEffect(() => {
    Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [slide]);
  useEffect(() => { // Android does not resize a transparent modal, so lift the sheet by the keyboard height
    if (Platform.OS !== 'android') return undefined;
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKb(e.endCoordinates.height));
    const b = Keyboard.addListener('keyboardDidHide', () => setKb(0));
    return () => { a.remove(); b.remove(); };
  }, []);

  useEffect(() => { const id = sheetH.addListener(({ value }) => { cur.current = value; }); return () => sheetH.removeListener(id); }, [sheetH]);

  const close = () => {
    Keyboard.dismiss();
    Animated.timing(slide, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE }).start(onClose);
  };
  const snapTo = (to) => Animated.spring(sheetH, { toValue: to, friction: 9, tension: 80, useNativeDriver: false }).start();
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [FULL, 0] });

  // Drag the handle / title up or down: stretches the sheet, snaps to half or full, or closes when pulled low.
  const toggleSizeRef = useRef(() => {});
  const startH = useRef(HALF);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 3,
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 3, // the drag wins over taps on child views
    onPanResponderGrant: () => { startH.current = cur.current; Keyboard.dismiss(); },
    onPanResponderMove: (_, g) => { sheetH.setValue(Math.max(HALF * 0.3, Math.min(FULL, startH.current - g.dy))); },
    onPanResponderRelease: (_, g) => {
      const h = cur.current;
      if (Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6) { toggleSizeRef.current(); return; } // a tap, not a drag
      if (h < HALF * 0.6 || (g.vy > 1.4 && h <= HALF + 4)) { close(); return; }
      if (g.vy < -0.5) snapTo(FULL);
      else if (g.vy > 0.5) snapTo(HALF);
      else snapTo(h > (HALF + FULL) / 2 ? FULL : HALF);
    },
  })).current;
  const toggleSize = () => snapTo(cur.current > (HALF + FULL) / 2 ? HALF : FULL);
  toggleSizeRef.current = toggleSize;

  return (
    <Modal visible transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', opacity: slide }}>
          <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
        </Animated.View>
        <View style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
          <Animated.View style={{ marginBottom: kb, transform: [{ translateY }] }}>
          <Animated.View style={{
            height: sheetH, maxHeight: FULL, backgroundColor: C.bg,
            borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderBottomWidth: 0, borderColor: C.line, overflow: 'hidden',
          }}>
            {/* big grab zone: the whole header (handle + title) drags the sheet, a tap toggles half/full */}
            <View {...pan.panHandlers} style={{ minHeight: 76, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.card }}
              accessibilityLabel="Resize comments" accessibilityRole="adjustable">
              <View style={{ alignItems: 'center', paddingTop: 6 }} pointerEvents="none">
                <View style={{ width: 64, height: 6, borderRadius: 3, backgroundColor: C.muted }} />
              </View>
              <View style={{ alignItems: 'center', paddingVertical: 14 }} pointerEvents="none">
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }}>{t('soc.comments')}</Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              {items === null ? <ActivityIndicator color={C.accent} style={{ marginTop: 30 }} /> : (
                <FlatList data={items} keyExtractor={(c) => String(c.id)} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}
                  ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 40 }]}>{t('soc.noComments')}</Text>}
                  renderItem={({ item: c }) => (
                    <View style={{ flexDirection: 'row', padding: 14 }}>
                      <UserAvatar name={c.author.username} size={34} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text><Text style={s.strong}>{c.author.username}</Text><Text style={s.small}>  {timeAgo(c.created_at, t)}</Text></Text>
                        <Text style={[s.text, { marginTop: 2 }]}>{c.body}</Text>
                      </View>
                      {c.can_delete && <Pressable onPress={() => remove(c)} hitSlop={10}><Ionicons name="trash-outline" size={18} color={C.muted} /></Pressable>}
                    </View>
                  )} />
              )}
            </View>
            {!!error && <Text style={[s.warning, { paddingHorizontal: 14 }]}>{error}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', padding: 10, paddingBottom: 10 + (kb ? 0 : insets.bottom), borderTopWidth: 1, borderTopColor: C.line }}>
              <TextInput value={text} onChangeText={setText} placeholder={t('soc.addComment')} placeholderTextColor={C.muted} maxLength={500} multiline
                style={{ flex: 1, color: C.text, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: C.line, maxHeight: 100 }} />
              <Pressable onPress={send} disabled={busy || !text.trim()} accessibilityLabel={t('soc.send')}
                style={{ width: 42, height: 42, borderRadius: 21, marginLeft: 8, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', opacity: busy || !text.trim() ? 0.45 : 1 }}>
                <Ionicons name="send" size={18} color={C.onAccent} />
              </Pressable>
            </View>
          </Animated.View>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

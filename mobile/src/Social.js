// Social layer: feed with posts / likes / comments, follow, user pages, people search.
// Official alerts arrive in the same feed as posts with an OFFICIAL tag (created by the server when an admin publishes one).
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Modal, Platform, Pressable, Share, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import CreatePost from './CreatePost';
import PostMenu from './PostMenu';
import { PostMedia } from './CreatePost/media';
import { DetailTags } from './CreatePost/PostDetails';
import { C, s, withAlpha } from './styles';
import { radius } from './theme';
import { AccentFill } from './ui';
import { Text, TextInput } from './text';
import { usePrefs } from './prefs';
import { FadeIn, ScalePress, stagger } from './motion';
import { SeverityBadge } from './Severity';
import { CommentsSheet } from './ReportEngage';

const PAGE = 20;
// server address + login token, needed to load post photos
const Media = createContext({});

export function timeAgo(iso, t) {
  const sec = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return t('soc.now');
  if (sec < 3600) return `${Math.floor(sec / 60)}${t('soc.m')}`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}${t('soc.h')}`;
  if (sec < 7 * 86400) return `${Math.floor(sec / 86400)}${t('soc.d')}`;
  return new Date(iso).toLocaleDateString();
}
export function confirmAction(message, okLabel, onOk) {
  if (Platform.OS === 'web') { if (window.confirm(message)) onOk(); return; }
  Alert.alert(message, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: okLabel, style: 'destructive', onPress: onOk }]);
}

export function UserAvatar({ name = '?', size = 40, official = false }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: official ? C.accent : C.line, alignItems: 'center', justifyContent: 'center' }}>
    {official ? <Ionicons name="shield-checkmark" size={size * 0.55} color={C.onAccent} />
      : <Text style={{ color: C.text, fontWeight: '800', fontSize: size * 0.42 }}>{(name[0] || '?').toUpperCase()}</Text>}
  </View>;
}

export function FollowButton({ api, userId, following, onChange, compact = false }) {
  const { t } = usePrefs();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try { const card = await api(`/api/users/${userId}/follow/`, { method: following ? 'DELETE' : 'POST' }); onChange(card); }
    catch (e) { /* keep state */ } finally { setBusy(false); }
  };
  return <Pressable onPress={toggle} disabled={busy} accessibilityRole="button"
    style={{ paddingHorizontal: compact ? 14 : 22, paddingVertical: compact ? 6 : 9, borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: C.accent, backgroundColor: following ? 'transparent' : C.accent, opacity: busy ? 0.6 : 1 }}>
    {!following && <AccentFill />}
    <Text style={{ color: following ? C.accent : C.onAccent, fontWeight: '700', fontSize: compact ? 12 : 14 }}>{following ? t('soc.followingBtn') : t('soc.follow')}</Text>
  </Pressable>;
}

// ---------- one post ----------
function PostCard({ post, api, onOpenUser, onOpenComments, onPatch, onRemoved }) {
  const { t, lang } = usePrefs();
  const official = post.kind === 'OFFICIAL';
  const media = useContext(Media);
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const toggleLike = async () => {
    const liked = !post.liked_by_me;
    onPatch(post.id, { liked_by_me: liked, likes_count: post.likes_count + (liked ? 1 : -1) });
    try {
      const res = await api(`/api/posts/${post.id}/like/`, { method: liked ? 'POST' : 'DELETE' });
      onPatch(post.id, { liked_by_me: res.liked, likes_count: res.likes_count });
    } catch { onPatch(post.id, { liked_by_me: !liked, likes_count: post.likes_count }); }
  };
  const share = () => Share.share({ message: `${official ? post.alert.title + '\n' : ''}${post.body}\n— ${post.author.username} (WardNet)` }).catch(() => {});
  const long = post.body.length > 280 && !expanded;
  // Full-width post: header with a menu, content, edge-to-edge media, counts, then three icons.
  const action = (icon, color, onPress, label) => <ScalePress onPress={onPress} scaleTo={0.85} accessibilityLabel={label}
    style={{ width: 48, minHeight: 46, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name={icon} size={23} color={color} />
  </ScalePress>;
  return <Pressable onPress={() => onOpenComments(post)} accessibilityRole="button"
    style={[{ paddingTop: 12, paddingHorizontal: 14, backgroundColor: C.card, borderBottomWidth: 6, borderBottomColor: C.line }, official && { backgroundColor: C.accentSoft }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable disabled={official} onPress={() => onOpenUser(post.author.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        <UserAvatar name={post.author.username} official={official} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={[s.strong, { fontSize: 15 }]} numberOfLines={1}>{post.author.username}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>{timeAgo(post.created_at, t)}</Text>
        </View>
      </Pressable>
      {official && <SeverityBadge level={post.alert.threat_level} size="sm" />}
      <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('pm.more')} style={{ marginLeft: 8, padding: 4 }}>
        <Ionicons name="ellipsis-vertical" size={19} color={C.muted} />
      </Pressable>
    </View>

    {official && <View style={{ marginTop: 10 }}>
      <Text style={{ color: C.text, fontSize: 17, fontWeight: '800' }}>{post.alert.title}</Text>
      <Text style={[s.small, { marginTop: 3 }]}>{post.alert.platform ? t(`platform.${post.alert.platform}`) : ''} · {post.alert.target}</Text>
    </View>}
    {!!post.body && <Text style={[s.text, { marginTop: 10, fontSize: 15, lineHeight: 22 }]} numberOfLines={long ? 6 : undefined}>{post.body}</Text>}
    {long && <Pressable onPress={() => setExpanded(true)}><Text style={{ color: C.accent, marginTop: 2 }}>{t('feed.more')}</Text></Pressable>}
    <DetailTags details={post} t={t} rtl={lang === 'ar'} />
    {!!post.sticker && <Text style={{ fontSize: 56, lineHeight: 70, marginTop: 6 }}>{post.sticker}</Text>}
    <View style={{ marginHorizontal: -14 }}><PostMedia items={post.images} base={media.base} token={media.token} t={t} flat /></View>

    {post.reports_count > 0 && <Text style={{ color: C.danger, fontSize: 12, fontWeight: '700', marginTop: 8 }}>{t('pm.flags', { n: post.reports_count })}</Text>}

    {(post.likes_count > 0 || post.comments_count > 0) && <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
      {post.likes_count > 0 && <>
        <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="heart" size={11} color={C.onMedia} />
        </View>
        <Text style={{ color: C.muted, fontSize: 13, marginLeft: 6 }}>{post.likes_count}</Text>
      </>}
      <View style={{ flex: 1 }} />
      {post.comments_count > 0 && <Text style={{ color: C.muted, fontSize: 13 }}>{post.comments_count} {t('soc.comments')}</Text>}
    </View>}

    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, marginHorizontal: -8, borderTopWidth: 1, borderTopColor: C.line }}>
      {action(post.liked_by_me ? 'heart' : 'heart-outline', post.liked_by_me ? C.danger : C.text, toggleLike, t('soc.like'))}
      {action('chatbox-outline', C.muted, () => onOpenComments(post), t('soc.comments'))}
      {action('arrow-redo-outline', C.muted, share, t('feed.share'))}
    </View>
    {menu && <PostMenu post={post} api={api} onClose={() => setMenu(false)} onShare={share} onOpenUser={onOpenUser} onPatch={onPatch} onRemoved={onRemoved} />}
  </Pressable>;
}

// ---------- modals ----------
function ModalHeader({ title, onClose }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', height: 54, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Back" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="arrow-back" size={24} color={C.text} />
    </Pressable>
    <Text style={{ flex: 1, color: C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>{title}</Text>
  </View>;
}

function CommentsModal({ post, api, onClose, onCount }) {
  return <CommentsSheet api={api} listUrl={`/api/posts/${post.id}/comments/`} deleteUrl={(c) => `/api/comments/${c.id}/`}
    onClose={onClose} onCount={(d) => onCount(post.id, d)} />;
}

function PersonRow({ person, api, onOpen }) {
  const [following, setFollowing] = useState(person.is_following);
  return <Pressable onPress={() => onOpen(person.id)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16 }}>
    <UserAvatar name={person.username} />
    <Text style={[s.strong, { flex: 1, marginLeft: 12 }]} numberOfLines={1}>{person.username}</Text>
    {!person.is_me && <FollowButton compact api={api} userId={person.id} following={following} onChange={(c) => setFollowing(c.is_following)} />}
  </Pressable>;
}

function PeopleModal({ api, onClose, onOpenUser }) {
  const { t } = usePrefs();
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  useEffect(() => {
    const id = setTimeout(() => api(`/api/users/search/?q=${encodeURIComponent(q.trim())}`).then(setList).catch(() => setList([])), 250);
    return () => clearTimeout(id);
  }, [api, q]);
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ModalHeader title={t('soc.people')} onClose={onClose} />
      <View style={{ flexDirection: 'row', alignItems: 'center', margin: 14, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.line }}>
        <Ionicons name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} autoFocus autoCapitalize="none" autoCorrect={false} placeholder={t('soc.searchPeople')} placeholderTextColor={C.muted}
          style={{ flex: 1, color: C.text, paddingVertical: 10, paddingHorizontal: 10 }} />
      </View>
      {list === null ? <ActivityIndicator color={C.accent} /> : <FlatList data={list} keyExtractor={(p) => String(p.id)} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 30 }]}>{t('soc.noUsers')}</Text>}
        renderItem={({ item }) => <PersonRow person={item} api={api} onOpen={onOpenUser} />} />}
    </SafeAreaView>
  </Modal>;
}

function Stat({ value, label, onPress }) {
  return <Pressable onPress={onPress} disabled={!onPress} style={{ flex: 1, alignItems: 'center' }}>
    <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }}>{value}</Text>
    <Text style={s.small}>{label}</Text>
  </Pressable>;
}

// A user's page: stats, follow button, tabs for posts / followers / following. Tapping a person pushes their page.
function UserPageModal({ startId, api, onClose, onOpenComments, patchSignal }) {
  const { t } = usePrefs();
  const [stack, setStack] = useState([startId]);
  const uid = stack[stack.length - 1];
  const [card, setCard] = useState(null);
  const [tab, setTab] = useState('posts');
  const [rows, setRows] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  const loadCard = useCallback(() => api(`/api/users/${uid}/`).then(setCard).catch((e) => setError(e.message)), [api, uid]);
  const loadRows = useCallback(async (before) => {
    try {
      const data = tab === 'posts'
        ? await api(`/api/users/${uid}/posts/?limit=${PAGE}${before ? `&before=${before}` : ''}`)
        : await api(`/api/users/${uid}/connections/?kind=${tab}`);
      setRows((v) => (before && v ? [...v, ...data] : data)); setHasMore(tab === 'posts' && data.length === PAGE);
    } catch (e) { setError(e.message); setRows([]); }
  }, [api, uid, tab]);
  useEffect(() => { setCard(null); setError(''); loadCard(); }, [loadCard]);
  useEffect(() => { setRows(null); loadRows(); }, [loadRows, patchSignal]);

  const patch = (id, p) => setRows((v) => v && v.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const open = (id) => { setTab('posts'); setStack((v) => [...v, id]); };
  const back = () => (stack.length > 1 ? (setTab('posts'), setStack((v) => v.slice(0, -1))) : onClose());

  const tabBtn = (key, label) => <Pressable key={key} onPress={() => setTab(key)} style={{ flex: 1, alignItems: 'center', paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: tab === key ? C.accent : 'transparent' }}>
    <Text style={{ color: tab === key ? C.text : C.muted, fontWeight: '700' }}>{label}</Text></Pressable>;

  return <Modal visible animationType="slide" onRequestClose={back}>
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ModalHeader title={card?.username || ''} onClose={back} />
      <FlatList data={rows || []} keyExtractor={(x) => String(x.id)}
        ListHeaderComponent={<View>
          {card ? <View style={{ padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <UserAvatar name={card.username} size={74} />
              <View style={{ flex: 1, flexDirection: 'row', marginLeft: 10 }}>
                <Stat value={card.posts_count} label={t('soc.posts')} onPress={() => setTab('posts')} />
                <Stat value={card.followers_count} label={t('soc.followers')} onPress={() => setTab('followers')} />
                <Stat value={card.following_count} label={t('soc.followingTab')} onPress={() => setTab('following')} />
              </View>
            </View>
            <Text style={[s.title, { marginTop: 12 }]}>{card.username}</Text>
            <Text style={s.small}>{t('soc.joined', { date: new Date(card.joined).toLocaleDateString() })}</Text>
            {!card.is_me && <View style={{ alignSelf: 'flex-start', marginTop: 12 }}><FollowButton api={api} userId={card.id} following={card.is_following} onChange={setCard} /></View>}
          </View> : error ? <Text style={[s.warning, { padding: 16 }]}>{error}</Text> : <ActivityIndicator color={C.accent} style={{ margin: 30 }} />}
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line }}>
            {tabBtn('posts', t('soc.posts'))}{tabBtn('followers', t('soc.followers'))}{tabBtn('following', t('soc.followingTab'))}
          </View>
        </View>}
        ListEmptyComponent={rows === null ? <ActivityIndicator color={C.accent} style={{ marginTop: 24 }} />
          : <Text style={[s.muted, { textAlign: 'center', marginTop: 30 }]}>{tab === 'posts' ? t('soc.noPostsUser') : t('soc.noUsers')}</Text>}
        ListFooterComponent={hasMore && rows?.length ? <Pressable onPress={() => loadRows(rows[rows.length - 1].id)} style={{ padding: 16, alignItems: 'center' }}><Text style={{ color: C.accent, fontWeight: '700' }}>{t('soc.loadMore')}</Text></Pressable> : null}
        renderItem={({ item }) => tab === 'posts'
          ? <PostCard post={item} api={api} onOpenUser={open} onOpenComments={onOpenComments} onPatch={patch}
              onRemoved={(id) => { setRows((v) => v.filter((x) => x.id !== id)); loadCard(); }} />
          : <PersonRow person={item} api={api} onOpen={open} />} />
    </SafeAreaView>
  </Modal>;
}

// ---------- the home feed ----------
export default function SocialFeed({ api, base, token, user, avatar, onReport }) {
  const { t } = usePrefs();
  const [scope, setScope] = useState('all');
  const [posts, setPosts] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [commentsFor, setCommentsFor] = useState(null);
  const [userPage, setUserPage] = useState(null);
  const [people, setPeople] = useState(false);
  const [signal, setSignal] = useState(0);

  const load = useCallback(async (before) => {
    setError('');
    try {
      const data = await api(`/api/posts/?scope=${scope}&limit=${PAGE}${before ? `&before=${before}` : ''}`);
      setPosts((v) => (before && v ? [...v, ...data] : data)); setHasMore(data.length === PAGE);
    } catch (e) { setError(e.message); setPosts((v) => v || []); }
  }, [api, scope]);
  useEffect(() => { setPosts(null); load(); }, [load]);

  const patch = (id, p) => setPosts((v) => v && v.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const bumpComments = (id, d) => { setPosts((v) => v && v.map((x) => (x.id === id ? { ...x, comments_count: Math.max(0, x.comments_count + d) } : x))); setSignal((n) => n + 1); };

  const tab = (key, label) => <Pressable key={key} onPress={() => setScope(key)} accessibilityRole="tab" accessibilityState={{ selected: scope === key }}
    style={{ paddingHorizontal: 16, paddingVertical: 8, marginRight: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: scope === key ? C.accent : C.line, backgroundColor: scope === key ? C.accentSoft : C.card }}>
    <Text style={{ color: scope === key ? C.text : C.muted, fontWeight: '700', fontSize: 13 }}>{label}</Text></Pressable>;

  return <Media.Provider value={{ base, token }}><View style={s.feed}>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10 }}>
      <Text style={[s.title, { flex: 1 }]}>{t('soc.home')}</Text>
      <Pressable onPress={() => setPeople(true)} accessibilityLabel={t('soc.people')} hitSlop={10}><Ionicons name="people-outline" size={26} color={C.text} /></Pressable>
    </View>
    <View style={{ flexDirection: 'row', paddingHorizontal: 14, marginTop: 8, paddingBottom: 10, borderBottomWidth: 6, borderBottomColor: C.line }}>{tab('all', t('soc.forYou'))}{tab('following', t('soc.followingTab'))}{tab('saved', t('pm.saved'))}</View>
    <CreatePost api={api} user={user} avatar={avatar} onReport={onReport} onPosted={(p) => setPosts((v) => [p, ...(v || [])])} />
    {!!error && <Text style={[s.warning, { padding: 14 }]}>{error}</Text>}
    {posts === null ? <ActivityIndicator color={C.accent} style={{ marginTop: 30 }} />
      : posts.length ? posts.map((p, i) => <FadeIn key={p.id} delay={i < 8 ? stagger(i) : 0}>
          <PostCard post={p} api={api} onOpenUser={setUserPage} onOpenComments={setCommentsFor} onPatch={patch}
            onRemoved={(id) => setPosts((v) => v.filter((x) => x.id !== id))} /></FadeIn>)
        : <View style={{ alignItems: 'center', padding: 36 }}>
            <Text style={s.strong}>{scope === 'all' ? t('soc.empty') : scope === 'saved' ? t('pm.savedEmpty') : t('soc.emptyFollowing')}</Text>
            <Text style={[s.muted, { textAlign: 'center', marginTop: 8 }]}>{scope === 'all' ? t('soc.emptySub') : scope === 'saved' ? t('pm.savedEmptySub') : t('soc.emptyFollowingSub')}</Text>
          </View>}
    {hasMore && !!posts?.length && <Pressable onPress={async () => { setLoadingMore(true); await load(posts[posts.length - 1].id); setLoadingMore(false); }} style={{ padding: 18, alignItems: 'center' }}>
      {loadingMore ? <ActivityIndicator color={C.accent} /> : <Text style={{ color: C.accent, fontWeight: '700' }}>{t('soc.loadMore')}</Text>}
    </Pressable>}
    <Pressable onPress={() => { setPosts(null); load(); }} style={{ padding: 16, alignItems: 'center' }}><Text style={s.muted}>{t('feed.refresh')}</Text></Pressable>

    {commentsFor && <CommentsModal post={commentsFor} api={api} onClose={() => setCommentsFor(null)} onCount={bumpComments} />}
    {people && <PeopleModal api={api} onClose={() => setPeople(false)} onOpenUser={(id) => { setPeople(false); setUserPage(id); }} />}
    {userPage != null && <UserPageModal startId={userPage} api={api} patchSignal={signal} onClose={() => { setUserPage(null); load(); }}
      onOpenComments={(p) => { setUserPage(null); setCommentsFor(p); }} />}
  </View></Media.Provider>;
}

// Button for the Profile tab: opens the signed-in user's own page
export function MyPageButton({ api, base, token, user }) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  return <View style={{ paddingHorizontal: 15, marginBottom: 6 }}>
    <Pressable onPress={() => setOpen(true)} style={[s.button, s.outline]}>
      <Text style={[s.buttonText, s.outlineText]}>{t('soc.myPage')}</Text>
      <Ionicons name="person-circle-outline" size={22} color={C.accent} />
    </Pressable>
    {open && <Media.Provider value={{ base, token }}><UserPageModal startId={user.id} api={api} patchSignal={0} onClose={() => setOpen(false)} onOpenComments={() => setOpen(false)} /></Media.Provider>}
  </View>;
}

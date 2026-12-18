// Instagram-Explore style search: mosaic grid of verified reports/alerts that open in a scrolling post view
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, FlatList, Modal, Pressable, ScrollView, Share, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, heatColor, mix, s, withAlpha } from './styles';
import HeatBar from './HeatBar';
import { PhotoCarousel, PrivatePhoto } from './Photos';
import { ReportEngage } from './ReportEngage';
import { colors } from './theme';
import { FadeIn, NATIVE, ScalePress } from './motion';
import { Text, TextInput } from './text';
import { usePrefs } from './prefs';

const GAP = 2;
const PLATFORMS = ['all', 'telegram', 'whatsapp', 'instagram', 'facebook', 'website', 'other'];
const PLATFORM_ICON = {
  telegram: 'paper-plane', whatsapp: 'logo-whatsapp', instagram: 'logo-instagram',
  facebook: 'logo-facebook', website: 'globe-outline', other: 'alert-circle',
};
const TONES = [colors.surface, mix(colors.surface, colors.neon, 0.15), mix(colors.surface, colors.neon, 0.3), mix(colors.bg, colors.neon, 0.2),
  mix(colors.bg, colors.surface, 0.5), mix(colors.surface, colors.neon, 0.2), colors.bg];

const toneFor = (item) => TONES[(item.id * 7 + item.platform.length) % TONES.length];
const iconFor = (item) => PLATFORM_ICON[item.platform] || PLATFORM_ICON.other;
const dateOf = (item) => (item.created_at ? new Date(item.created_at).toLocaleDateString() : '');

function normalize(alerts, reports) {
  const a = alerts.map((x) => ({
    key: `a${x.id}`, kind: 'alert', id: x.id, platform: (x.platform || 'other').toLowerCase(),
    title: x.title, target: x.target, description: x.description, level: x.threat_level,
    count: x.reports_count, created_at: x.created_at,
  }));
  const r = reports.map((x) => ({
    key: `r${x.id}`, kind: 'report', id: x.id, platform: (x.platform || 'other').toLowerCase(),
    title: x.scam_type, target: x.target, description: x.description, heat: x.heat, photos: x.screenshots || [], likes: x.likes_count, liked: x.liked_by_me, comments: x.comments_count, created_at: x.created_at,
  }));
  return [...a, ...r].sort((p, q) => (q.created_at || '').localeCompare(p.created_at || ''));
}

export default function ExploreScreen({ api, base, token, onOpenPosts }) {
  const { t } = usePrefs();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('all');
  const [width, setWidth] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const [alerts, reports] = await Promise.allSettled([api('/api/alerts/'), api('/api/feed/')]);
    if (alerts.status === 'rejected' && reports.status === 'rejected') setError(alerts.reason?.message || 'Could not load.');
    setItems(normalize(
      alerts.status === 'fulfilled' ? alerts.value || [] : [],
      reports.status === 'fulfilled' ? reports.value || [] : [],
    ));
    setLoading(false);
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => (platform === 'all' || it.platform === platform) && (!q
      || [it.title, it.target, it.description, it.platform].some((f) => (f || '').toLowerCase().includes(q))));
  }, [items, query, platform]);

  return (
    <View style={{ width: '100%', maxWidth: 935, alignSelf: 'center' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
        <View style={searchBoxStyle()}>
          <Ionicons name="search" size={17} color={C.muted} />
          <TextInput
            value={query} onChangeText={setQuery} placeholder={t('explore.search')}
            placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false}
            style={{ flex: 1, color: C.text, fontSize: 15, paddingVertical: 9, marginLeft: 8, outlineStyle: 'none' }}
          />
          {!!query && (
            <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={17} color={C.muted} />
            </Pressable>
          )}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10 }}>
        {PLATFORMS.map((p) => (
          <ScalePress key={p} onPress={() => setPlatform(p)} scaleTo={0.9}
            style={[s.chip, { flexDirection: 'row', alignItems: 'center' }, p === platform && s.chipSelected]}>
            {p !== 'all' && <Ionicons name={PLATFORM_ICON[p]} size={12} color={p === platform ? C.onAccent : C.muted} style={{ marginRight: 5 }} />}
            <Text style={[s.chipLabel, p === platform && s.chipLabelSelected]}>{p === 'all' ? t('explore.forYou') : t(`platform.${p}`)}</Text>
          </ScalePress>
        ))}
      </ScrollView>

      {!!error && <Text style={s.warning}>{error}</Text>}
      {loading ? <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />
        : !filtered.length ? (
          <FadeIn style={{ alignItems: 'center', padding: 40 }}>
            <Ionicons name="shield-checkmark-outline" size={42} color={C.muted} />
            <Text style={[s.strong, { marginTop: 10 }]}>{t('explore.empty')}</Text>
            <Text style={[s.muted, { textAlign: 'center', marginTop: 6 }]}>{t('explore.emptySub')}</Text>
          </FadeIn>
        ) : width > 0 && <Mosaic items={filtered} width={width} base={base} token={token} onOpen={(i) => onOpenPosts?.(filtered, i)} />}

    </View>
  );
}

/** Uniform 3-column grid: every report is the same square tile. */
function Mosaic({ items, width, base, token, onOpen }) {
  const tile = Math.floor((width - GAP * 2) / 3);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {items.map((it, i) => <Tile key={it.key} item={it} w={tile} h={tile} base={base} token={token} index={i} onPress={() => onOpen(i)} />)}
    </View>
  );
}

function Tile({ item, w, h, base, token, index, onPress }) {
  const reel = false;
  const photo = item.photos?.[0];
  return (
    <FadeIn delay={Math.min(index, 14) * 35} from={10}>
      <ScalePress onPress={onPress} scaleTo={0.94} accessibilityLabel={`${item.title}, ${item.target}`}
        style={{ width: w, height: h, backgroundColor: toneFor(item), overflow: 'hidden' }}>
        {photo
          ? <View style={{ position: 'absolute', top: 0, left: 0 }}><PrivatePhoto base={base} token={token} url={photo.url} size={w} /></View>
          : <Ionicons name={iconFor(item)} size={64} color={withAlpha(colors.text, 0.12)} style={{ position: 'absolute', right: -14, top: 6 }} />}
        <View style={{ position: 'absolute', top: 7, right: 7 }}>
          <Ionicons name={reel ? 'play' : item.kind === 'alert' ? 'warning' : 'shield-checkmark'} size={15} color={colors.text} />
        </View>
        {item.kind === 'alert' && !!item.level && (
          <View style={{ position: 'absolute', top: 7, left: 7, backgroundColor: heatColor(item.level), borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ color: colors.bg, fontSize: 9, fontWeight: '800' }}>{item.level}</Text>
          </View>
        )}
        {item.kind === 'report' && !!item.heat && (
          <View style={{ position: 'absolute', top: 7, left: 7 }}><HeatBar heat={item.heat} flameOnly /></View>
        )}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 7, backgroundColor: C.scrim }}>
          <Text numberOfLines={reel ? 3 : 2} style={{ color: colors.text, fontWeight: '800', fontSize: reel ? 14 : 11.5 }}>{item.title}</Text>
          <Text numberOfLines={1} style={{ color: colors.neon, fontSize: 10, marginTop: 2 }}>{item.target}</Text>
        </View>
      </ScalePress>
    </FadeIn>
  );
}

/** Instagram-style post view: a normal free-scrolling feed that opens at the tapped post.
 *  Rendered by App inside the content area (not a Modal) so the bottom tab bar stays on screen. */
export function PostViewer({ items, start, api, base, token, onClose, bottomSpace = 0 }) {
  const { t } = usePrefs();
  const scroller = useRef(null);
  const jumped = useRef(false);

  const onItemLayout = (index) => (e) => {
    if (index === start && !jumped.current) {
      jumped.current = true;
      const y = e.nativeEvent.layout.y;
      requestAnimationFrame(() => scroller.current?.scrollTo({ y, animated: false }));
    }
  };

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" style={{ padding: 6 }}>
          <Ionicons name="chevron-back" size={26} color={C.text} />
        </Pressable>
        <Text style={{ color: C.text, fontSize: 18, fontWeight: '800', marginLeft: 4 }}>{t('explore.reels')}</Text>
      </View>
      <ScrollView ref={scroller} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: bottomSpace + 16 }}>
        {items.map((item, i) => (
          <View key={item.key} onLayout={onItemLayout(i)}><PostCard item={item} api={api} base={base} token={token} /></View>
        ))}
      </ScrollView>
    </View>
  );
}

function PostCard({ item, api, base, token }) {
  const { t } = usePrefs();
  const [expanded, setExpanded] = useState(false);
  const isAlert = item.kind === 'alert';
  const share = () => Share.share({
    message: `WardNet ${isAlert ? 'verified alert' : 'verified report'}: ${item.title}\n${item.target}\n\n${item.description}`,
  }).catch(() => {});
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10 }}>
        <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.accent, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
          <Ionicons name={iconFor(item)} size={16} color={C.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontWeight: '800', fontSize: 14 }}>{isAlert ? 'wardnet.security' : 'verified.report'}</Text>
          <Text style={{ color: C.muted, fontSize: 11 }}>{t(`platform.${item.platform}`)} · {dateOf(item)}</Text>
        </View>
        {isAlert && !!item.level && (
          <View style={{ backgroundColor: heatColor(item.level), borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ color: colors.bg, fontSize: 10, fontWeight: '800' }}>{item.level}</Text>
          </View>
        )}
      </View>
      {item.photos?.length ? <PhotoCarousel photos={item.photos} base={base} token={token} /> : (
      <View style={{ width: '100%', aspectRatio: 1, backgroundColor: toneFor(item), overflow: 'hidden', justifyContent: 'flex-end' }}>
        <Ionicons name={iconFor(item)} size={200} color={withAlpha(colors.text, 0.10)} style={{ position: 'absolute', right: -30, top: 20 }} />
        <View style={{ padding: 16, backgroundColor: C.scrim }}>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800' }} numberOfLines={3}>{item.title}</Text>
          <Text style={{ color: C.accent, fontSize: 14, fontWeight: '700', marginTop: 4 }} numberOfLines={1}>{item.target}</Text>
        </View>
      </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10 }}>
        {!isAlert && <View style={{ marginRight: 18 }}><ReportEngage item={item} api={api} /></View>}
        <Pressable onPress={share} hitSlop={8} accessibilityLabel={t('explore.share')} style={{ marginRight: 16 }}>
          <Ionicons name="paper-plane-outline" size={25} color={C.text} />
        </Pressable>
        <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={8} accessibilityLabel={expanded ? t('explore.less') : t('explore.more')}>
          <Ionicons name={expanded ? 'chevron-up-circle-outline' : 'information-circle-outline'} size={26} color={C.text} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {isAlert && <><Ionicons name="people-outline" size={15} color={C.muted} /><Text style={{ color: C.muted, fontSize: 12, marginLeft: 5 }}>{item.count ?? 0}</Text></>}
      </View>
      {!isAlert && !!item.heat && <View style={{ paddingHorizontal: 12, paddingTop: 10 }}><HeatBar heat={item.heat} /></View>}
      <Pressable onPress={() => setExpanded((v) => !v)} style={{ paddingHorizontal: 14, paddingTop: 8 }}>
        <Text style={{ color: C.text, fontSize: 14, lineHeight: 20 }} numberOfLines={expanded ? undefined : 3}>
          <Text style={{ fontWeight: '800' }}>{item.target}  </Text>{item.description}
        </Text>
        {!expanded && <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{t('explore.more')}</Text>}
      </Pressable>
    </View>
  );
}

const searchBoxStyle = () => ({
  flexDirection: 'row', alignItems: 'center', backgroundColor: C.card,
  borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: C.line,
});

// Instagram-Explore style search: mosaic grid of verified reports/alerts that open in a vertical "reels" viewer
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, FlatList, Modal, Pressable, ScrollView, Share, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, heatColor, mix, s, withAlpha } from './styles';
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
const TONES = [colors.slate, mix(colors.slate, colors.cyan, 0.15), mix(colors.slate, colors.cyan, 0.3), mix(colors.black, colors.cyan, 0.2),
  mix(colors.black, colors.slate, 0.5), mix(colors.slate, colors.cyanLight, 0.2), colors.black];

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
    title: x.scam_type, target: x.target, description: x.description, created_at: x.created_at,
  }));
  return [...a, ...r].sort((p, q) => (q.created_at || '').localeCompare(p.created_at || ''));
}

export default function ExploreScreen({ api }) {
  const { t } = usePrefs();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('all');
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(null); // index into `filtered`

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
        ) : width > 0 && <Mosaic items={filtered} width={width} onOpen={setOpen} />}

      {open != null && <ReelViewer items={filtered} start={open} onClose={() => setOpen(null)} />}
    </View>
  );
}

/** Instagram explore layout: blocks of 5 = one tall "reel" tile + a 2x2 grid, alternating sides. */
function Mosaic({ items, width, onOpen }) {
  const tile = Math.floor((width - GAP * 2) / 3);
  const tall = tile * 2 + GAP;
  const blocks = [];
  for (let i = 0; i < items.length; i += 5) blocks.push(items.slice(i, i + 5));

  return blocks.map((block, b) => {
    const base = b * 5;
    if (block.length < 5) {
      return (
        <View key={b} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginBottom: GAP }}>
          {block.map((it, j) => <Tile key={it.key} item={it} w={tile} h={tile} index={base + j} onPress={() => onOpen(base + j)} />)}
        </View>
      );
    }
    const reel = <Tile key={block[0].key} item={block[0]} w={tile} h={tall} reel index={base} onPress={() => onOpen(base)} />;
    const grid = (
      <View key="grid" style={{ width: tall, flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
        {block.slice(1).map((it, j) => (
          <Tile key={it.key} item={it} w={tile} h={tile} index={base + j + 1} onPress={() => onOpen(base + j + 1)} />
        ))}
      </View>
    );
    return (
      <View key={b} style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP }}>
        {b % 2 === 0 ? [grid, reel] : [reel, grid]}
      </View>
    );
  });
}

function Tile({ item, w, h, reel = false, index, onPress }) {
  return (
    <FadeIn delay={Math.min(index, 14) * 35} from={10}>
      <ScalePress onPress={onPress} scaleTo={0.94} accessibilityLabel={`${item.title}, ${item.target}`}
        style={{ width: w, height: h, backgroundColor: toneFor(item), overflow: 'hidden' }}>
        <Ionicons name={iconFor(item)} size={reel ? 110 : 64} color={withAlpha(colors.white, 0.12)}
          style={{ position: 'absolute', right: -14, top: reel ? h * 0.22 : 6 }} />
        <View style={{ position: 'absolute', top: 7, right: 7 }}>
          <Ionicons name={reel ? 'play' : item.kind === 'alert' ? 'warning' : 'shield-checkmark'} size={15} color={colors.white} />
        </View>
        {item.kind === 'alert' && !!item.level && (
          <View style={{ position: 'absolute', top: 7, left: 7, backgroundColor: heatColor(item.level), borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ color: colors.black, fontSize: 9, fontWeight: '800' }}>{item.level}</Text>
          </View>
        )}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 7, backgroundColor: C.scrim }}>
          <Text numberOfLines={reel ? 3 : 2} style={{ color: colors.white, fontWeight: '800', fontSize: reel ? 14 : 11.5 }}>{item.title}</Text>
          <Text numberOfLines={1} style={{ color: C.accent, fontSize: 10, marginTop: 2 }}>{item.target}</Text>
        </View>
      </ScalePress>
    </FadeIn>
  );
}

/** Full-screen vertical pager, one report per page, like Instagram reels. */
function ReelViewer({ items, start, onClose }) {
  const { t } = usePrefs();
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(start);
  const viewConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const onViewable = useRef(({ viewableItems }) => {
    if (viewableItems[0]?.index != null) setActive(viewableItems[0].index);
  }).current;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.black }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {height > 0 && (
          <FlatList
            data={items}
            keyExtractor={(it) => it.key}
            pagingEnabled
            snapToInterval={height}
            decelerationRate="fast"
            showsVerticalScrollIndicator={false}
            initialScrollIndex={start}
            getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={viewConfig}
            windowSize={3}
            renderItem={({ item, index }) => (
              <Reel item={item} height={height} active={index === active} insets={insets} />
            )}
          />
        )}
        <View style={{ position: 'absolute', top: insets.top + 8, left: 8, right: 16, flexDirection: 'row', alignItems: 'center' }}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" style={{ padding: 6 }}>
            <Ionicons name="chevron-back" size={26} color={colors.white} />
          </Pressable>
          <Text style={{ color: colors.white, fontSize: 20, fontWeight: '800', marginLeft: 4 }}>{t('explore.reels')}</Text>
          <View style={{ flex: 1 }} />
          <Text style={{ color: withAlpha(colors.white, 0.7), fontSize: 12, fontWeight: '700' }}>{active + 1} / {items.length}</Text>
        </View>
      </View>
    </Modal>
  );
}

function Reel({ item, height, active, insets }) {
  const { t } = usePrefs();
  const [expanded, setExpanded] = useState(false);
  const enter = useRef(new Animated.Value(active ? 1 : 0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) { enter.setValue(0); return undefined; }
    Animated.timing(enter, { toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, enter, pulse]);

  const share = () => Share.share({
    message: `WardNet ${item.kind === 'alert' ? 'verified alert' : 'verified report'}: ${item.title}\n${item.target}\n\n${item.description}`,
  }).catch(() => {});

  const iconScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const slide = enter.interpolate({ inputRange: [0, 1], outputRange: [30, 0] });

  return (
    <View style={{ height, backgroundColor: toneFor(item), overflow: 'hidden' }}>
      <Animated.View style={{ position: 'absolute', top: height * 0.18, alignSelf: 'center', transform: [{ scale: iconScale }] }}>
        <Ionicons name={iconFor(item)} size={190} color={withAlpha(colors.white, 0.10)} />
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.55, backgroundColor: C.scrim }} />

      <Animated.View style={{ position: 'absolute', right: 12, bottom: insets.bottom + 40, alignItems: 'center', opacity: enter }}>
        <ReelAction icon="paper-plane-outline" label={t('explore.share')} onPress={share} />
        <ReelAction icon={expanded ? 'contract-outline' : 'expand-outline'} label={expanded ? t('explore.less') : t('explore.more')} onPress={() => setExpanded((v) => !v)} />
        {item.kind === 'alert' && <ReelAction icon="people-outline" label={String(item.count ?? 0)} />}
      </Animated.View>

      <Animated.View style={{
        position: 'absolute', left: 16, right: 76, bottom: insets.bottom + 34,
        opacity: enter, transform: [{ translateY: slide }],
      }}>
        <View style={[s.row, { marginBottom: 10 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.accent, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center', marginRight: 9 }}>
            <Ionicons name={iconFor(item)} size={16} color={colors.white} />
          </View>
          <Text style={{ color: colors.white, fontWeight: '800', fontSize: 14 }}>
            {item.kind === 'alert' ? 'wardnet.security' : 'verified.report'}
          </Text>
          <View style={{ marginLeft: 8, borderWidth: 1, borderColor: withAlpha(colors.white, 0.7), borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 }}>
            <Text style={{ color: colors.white, fontSize: 10, fontWeight: '800' }}>{item.kind === 'alert' ? item.level || 'ALERT' : t('explore.verified')}</Text>
          </View>
        </View>
        <Text style={{ color: colors.white, fontSize: 24, fontWeight: '800', marginBottom: 4 }} numberOfLines={3}>{item.title}</Text>
        <Text style={{ color: C.accent, fontSize: 15, fontWeight: '700', marginBottom: 8 }} numberOfLines={1}>{item.target}</Text>
        <Pressable onPress={() => setExpanded((v) => !v)}>
          <Text style={{ color: withAlpha(colors.white, 0.92), fontSize: 14, lineHeight: 20 }} numberOfLines={expanded ? 14 : 3}>
            {item.description}
          </Text>
        </Pressable>
        <Text style={{ color: withAlpha(colors.white, 0.6), fontSize: 11, marginTop: 8, letterSpacing: 0.4 }}>
          {t(`platform.${item.platform}`)} · {dateOf(item)}
        </Text>
      </Animated.View>
    </View>
  );
}

function ReelAction({ icon, label, onPress }) {
  return (
    <ScalePress onPress={onPress} disabled={!onPress} scaleTo={0.8} style={{ alignItems: 'center', marginBottom: 18 }}>
      <Ionicons name={icon} size={28} color={colors.white} />
      <Text style={{ color: colors.white, fontSize: 11, fontWeight: '700', marginTop: 3 }}>{label}</Text>
    </ScalePress>
  );
}

const searchBoxStyle = () => ({
  flexDirection: 'row', alignItems: 'center', backgroundColor: C.card,
  borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: C.line,
});

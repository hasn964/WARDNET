// Floating slate pill navigation; a cyan-tinted notch slides to the active tab
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE } from './motion';
import { C, getCardShadow, withAlpha } from './styles';
import { colors, fonts, radius } from './theme';

const PAD = 8;
// Space the floating pill takes at the bottom (height 66 + margin), for content that must clear it
export const TAB_BAR_HEIGHT = 84;

/**
 * tabs: [{ key, label, icon, activeIcon, badge? }]
 *   badge: true shows a dot
 */
export default function PillTabBar({ tabs, activeKey, onChange, bottom = 12 }) {
  const [layouts, setLayouts] = useState({}); // key -> { x, w }, measured from the real tab items
  const index = Math.max(0, tabs.findIndex((t) => t.key === activeKey));
  const pos = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    Animated.spring(pos, { toValue: index, friction: 9, tension: 90, useNativeDriver: NATIVE }).start();
  }, [index, pos]);

  const ready = tabs.every((t) => layouts[t.key]);
  const xs = tabs.map((t) => layouts[t.key]?.x ?? 0);
  const ws = tabs.map((t) => layouts[t.key]?.w ?? 0);
  const range = tabs.map((_, i) => i);
  const single = tabs.length < 2;
  const translateX = ready && !single ? pos.interpolate({ inputRange: range, outputRange: xs }) : xs[0] || 0;
  const notchW = ws[0] || 0; // all tabs are flex:1, so they share one width

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={[styles.bar, { backgroundColor: C.card, borderColor: C.line }, getCardShadow()]}>
        {ready && (
          <Animated.View pointerEvents="none" style={[styles.notch, { backgroundColor: withAlpha(C.accent, 0.14), borderColor: withAlpha(C.accent, 0.35) }, { width: notchW, transform: [{ translateX }] }]} />
        )}
        {tabs.map((tab) => (
          <TabItem key={tab.key} tab={tab} active={tab.key === activeKey} onPress={() => onChange(tab.key)}
            onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setLayouts((p) => (p[tab.key]?.x === x && p[tab.key]?.w === width ? p : { ...p, [tab.key]: { x, w: width } })); }} />
        ))}
      </View>
    </View>
  );
}

function TabItem({ tab, active, onPress, onLayout }) {
  const anim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, { toValue: active ? 1 : 0, friction: 6, tension: 120, useNativeDriver: NATIVE }).start();
  }, [active, anim]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={tab.label}
    >
      <Animated.View style={[styles.itemInner, { transform: [{ translateY }] }]}>
        <Animated.View style={{ transform: [{ scale }] }}>
          <Ionicons name={active ? tab.activeIcon || tab.icon : tab.icon} size={22} color={active ? C.accent : C.muted} />
          {tab.badge ? <View style={[styles.badge, { borderColor: C.card }]} /> : null}
        </Animated.View>
        <Animated.View style={[styles.dot, { backgroundColor: C.accent, opacity: anim, transform: [{ scale: anim }] }]} />
        <Text numberOfLines={1} style={[styles.label, { color: active ? C.accent : C.muted }]}>{tab.label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 520,
    height: 66,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: PAD,
  },
  notch: {
    position: 'absolute',
    left: 0,
    top: 7,
    bottom: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  item: { flex: 1 },
  itemInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.mono, fontSize: 9, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 2 },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 3 },
  badge: {
    position: 'absolute', top: -1, right: -3, width: 9, height: 9, borderRadius: 5,
    backgroundColor: C.heat.high, borderWidth: 1.5,
  },
});

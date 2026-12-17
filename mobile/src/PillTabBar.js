// Floating black bottom navigation with a raised, blue-outlined notch that slides to the active tab
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE } from './motion';
import { clayPressed, clayRaised, colors } from './theme';

// Claymorphism: the bar is a raised pill on the app surface; the active tab is pressed into it.
const RED = '#3D8BFF';
const MUTED = '#9AA5B1';
const PAD = 8;

/**
 * tabs: [{ key, label, icon, activeIcon, badge? }]
 *   badge: true shows a dot
 */
export default function PillTabBar({ tabs, activeKey, onChange, bottom = 12 }) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, tabs.findIndex((t) => t.key === activeKey));
  const pos = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    Animated.spring(pos, { toValue: index, friction: 9, tension: 90, useNativeDriver: NATIVE }).start();
  }, [index, pos]);

  const tabW = width ? (width - PAD * 2) / tabs.length : 0;
  const last = Math.max(1, tabs.length - 1);
  const translateX = pos.interpolate({ inputRange: [0, last], outputRange: [PAD, PAD + tabW * last] });

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={[styles.bar, { backgroundColor: colors.navy }, clayRaised(8)]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Animated.View pointerEvents="none" style={[styles.notch, clayPressed(4), { width: tabW, transform: [{ translateX }] }]} />
        )}
        {tabs.map((tab) => (
          <TabItem key={tab.key} tab={tab} active={tab.key === activeKey} onPress={() => onChange(tab.key)} />
        ))}
      </View>
    </View>
  );
}

function TabItem({ tab, active, onPress }) {
  const anim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, { toValue: active ? 1 : 0, friction: 6, tension: 120, useNativeDriver: NATIVE }).start();
  }, [active, anim]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <Pressable
      onPress={onPress}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={tab.label}
    >
      <Animated.View style={[styles.itemInner, { transform: [{ translateY }] }]}>
        <Animated.View style={{ transform: [{ scale }] }}>
          <Ionicons name={active ? tab.activeIcon || tab.icon : tab.icon} size={22} color={active ? RED : MUTED} />
          {tab.badge ? <View style={styles.badge} /> : null}
        </Animated.View>
        <Animated.View style={[styles.dot, { opacity: anim, transform: [{ scale: anim }] }]} />
        <Text numberOfLines={1} style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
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
    borderRadius: 33,
    paddingHorizontal: PAD,
  },
  notch: {
    position: 'absolute',
    left: 0,
    top: 7,
    bottom: 7,
    borderRadius: 26,
  },
  item: { flex: 1 },
  itemInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10.5, marginTop: 2, fontWeight: '500', color: MUTED },
  labelActive: { color: '#E4E8EC', fontWeight: '700' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: RED, marginTop: 3 },
  badge: {
    position: 'absolute', top: -1, right: -3, width: 9, height: 9, borderRadius: 5,
    backgroundColor: RED, borderWidth: 1.5, borderColor: '#1C242D',
  },
});

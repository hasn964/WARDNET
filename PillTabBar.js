// Floating pill-shaped bottom navigation for WardNet
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadow } from './theme';

/**
 * tabs: [{ key, label, icon, activeIcon, badge }]
 *   icon / activeIcon are Ionicons names, e.g. 'home-outline' / 'home'
 *   badge: true shows a peach dot (e.g. new alerts)
 */
export default function PillTabBar({ tabs, activeKey, onChange, showLogo = true, onLogoPress, bottom = 16 }) {
  const logoVisible = showLogo && tabs.length <= 5; // keep it readable on narrow phones
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={[styles.bar, shadow]}>
        {logoVisible && (
          <Pressable
            onPress={onLogoPress}
            style={styles.logo}
            accessibilityRole="button"
            accessibilityLabel="WardNet"
          >
            <Ionicons name="shield-checkmark" size={24} color={colors.text} />
          </Pressable>
        )}
        {tabs.map((tab) => (
          <TabItem
            key={tab.key}
            tab={tab}
            active={tab.key === activeKey}
            onPress={() => onChange(tab.key)}
          />
        ))}
      </View>
    </View>
  );
}

function TabItem({ tab, active, onPress }) {
  const anim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: active ? 1 : 0,
      friction: 7,
      tension: 80,
      useNativeDriver: false,
    }).start();
  }, [active, anim]);

  const backgroundColor = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(181,26,43,0)', colors.crimson],
  });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });
  const color = active ? colors.text : colors.textMuted;

  return (
    <Pressable
      onPress={onPress}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={tab.label}
    >
      <Animated.View style={[styles.itemInner, { backgroundColor, transform: [{ translateY }] }]}>
        <View>
          <Ionicons name={active ? tab.activeIcon || tab.icon : tab.icon} size={22} color={color} />
          {tab.badge ? <View style={styles.badge} /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.label, { color }, active && styles.labelActive]}>
          {tab.label}
        </Text>
        {active ? <View style={styles.activeDot} /> : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: radius.pill,
    padding: 6,
    borderWidth: 1,
    borderColor: colors.slate,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.crimson,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    borderWidth: 2,
    borderColor: colors.peach,
  },
  item: { flex: 1 },
  itemInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    marginHorizontal: 2,
    borderRadius: 20,
    minHeight: 56,
  },
  label: { fontSize: 10.5, marginTop: 3, fontWeight: '500' },
  labelActive: { fontWeight: '700' },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.peach,
    marginTop: 3,
  },
  badge: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.peach,
    borderWidth: 1.5,
    borderColor: colors.navy,
  },
});

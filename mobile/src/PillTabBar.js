// Floating bottom navigation. The active icon sits in a ball resting in a dip in the bar.
// On a tab change the ball sinks into the bar, the empty dip slides over, and the ball pops up at the new tab.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE } from './motion';
import { C, themeMode } from './styles';

const PAD = 14;
const BAR_H = 62;
const BAR_RADIUS = 24;
const BALL = 42;
const BALL_CY = 2; // ball centre, measured down from the top edge of the bar
const SINK = 40; // how far the ball drops to be fully hidden behind the bar

// Bar body with the dip cut out, as white masks tinted at runtime. NOTCH_W x BAR_H, so the sizes must stay in step.
const NOTCH_W = 76;
const NOTCH_LINE = require('./assets/notch-line.png');
const NOTCH_FILL = require('./assets/notch-fill.png'); // same dip, 1pt further in, which leaves the line visible as a border

// Space the bar and its raised ball take at the bottom, for content that must clear them
export const TAB_BAR_HEIGHT = 92;

/**
 * tabs: [{ key, label, icon, activeIcon, badge? }]
 *   badge: true shows a dot
 */
export default function PillTabBar({ tabs, activeKey, onChange, bottom = 12 }) {
  const [width, setWidth] = useState(0);
  const [layouts, setLayouts] = useState({}); // key -> centre x, measured from the real tab items
  const index = Math.max(0, tabs.findIndex((t) => t.key === activeKey));
  const [ballIndex, setBallIndex] = useState(index); // icon in the ball; changes only while the ball is hidden
  const pos = useRef(new Animated.Value(index)).current; // where the dip is, in tabs
  const rise = useRef(new Animated.Value(1)).current; // 0 = ball hidden in the bar, 1 = resting in the dip
  const icon = useRef(new Animated.Value(1)).current; // icon growing in inside the ball
  const target = useRef(index);

  useEffect(() => {
    if (target.current === index) return undefined;
    target.current = index;
    const slide = Animated.timing(pos, { toValue: index, delay: 60, duration: 340, easing: Easing.bezier(0.5, 0, 0.2, 1), useNativeDriver: NATIVE });
    const sink = Animated.timing(rise, { toValue: 0, duration: 130, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE });
    const popUp = Animated.parallel([
      Animated.sequence([
        Animated.delay(120),
        Animated.spring(rise, { toValue: 1, friction: 6, tension: 110, useNativeDriver: NATIVE }),
      ]),
      Animated.sequence([
        Animated.delay(200),
        Animated.timing(icon, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.6)), useNativeDriver: NATIVE }),
      ]),
    ]);
    slide.start();
    sink.start(({ finished }) => {
      if (!finished) return; // another tab was tapped; that run takes over from here
      icon.setValue(0);
      setBallIndex(index);
      popUp.start();
    });
    return () => { slide.stop(); sink.stop(); popUp.stop(); };
  }, [index, pos, rise, icon]);

  const ready = width > 0 && tabs.every((t) => layouts[t.key] != null);
  const centres = tabs.map((t) => layouts[t.key] ?? 0);
  const x = ready && tabs.length > 1
    ? pos.interpolate({ inputRange: tabs.map((_, i) => i), outputRange: centres, extrapolate: 'clamp' })
    : centres[0] || 0;
  const ballTab = tabs[ballIndex] || tabs[index];

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {ready && ballTab && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ltr]}>
            <View style={[StyleSheet.absoluteFill, styles.shape, { boxShadow: themeMode === 'light' ? '0 6px 18px rgba(15,15,15,0.10)' : '0 10px 18px rgba(0,0,0,0.35)' }]} />
            <Animated.View style={[styles.ball, { backgroundColor: C.card, borderColor: C.line }, {
              transform: [
                { translateX: x },
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [SINK, 0] }) },
                { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1], extrapolate: 'clamp' }) },
              ],
            }]}>
              <Animated.View style={{ opacity: icon.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: icon }] }}>
                <TabIcon tab={ballTab} active />
              </Animated.View>
            </Animated.View>
            <View style={[StyleSheet.absoluteFill, styles.shape, styles.clip]}>
              <Body x={x} width={width} inset={0} color={C.line} />
            </View>
            <View style={[styles.inner, styles.clip]}>
              <View style={styles.innerOrigin}>
                <Body x={x} width={width} inset={1} color={C.card} />
              </View>
            </View>
          </View>
        )}
        {tabs.map((tab, i) => (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            onLayout={(e) => {
              const { x: left, width: w } = e.nativeEvent.layout;
              const centre = left + w / 2;
              setLayouts((p) => (p[tab.key] === centre ? p : { ...p, [tab.key]: centre }));
            }}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab.key === activeKey }}
            accessibilityLabel={tab.label}
          >
            {/* fades out while the dip is over it, so it also blinks as the dip passes by */}
            <Animated.View style={{ opacity: pos.interpolate({ inputRange: [i - 0.95, i - 0.45, i + 0.45, i + 0.95], outputRange: [1, 0, 0, 1], extrapolate: 'clamp' }) }}>
              <TabIcon tab={tab} />
            </Animated.View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** The bar as one long strip (solid, dip, solid) that slides under a rounded clip. */
function Body({ x, width, inset, color }) {
  const side = { position: 'absolute', top: inset, height: BAR_H - inset, width, backgroundColor: color };
  return (
    <Animated.View style={[styles.strip, { transform: [{ translateX: x }] }]}>
      {/* the solid parts overlap the image by 1pt so no gap shows at fractional positions */}
      <View style={[side, { left: -NOTCH_W / 2 - width + 1 }]} />
      <View style={styles.notch}>
        {Platform.OS === 'web'
          ? <svg width={NOTCH_W} height={BAR_H} style={{ display: 'block' }}><path d={notchPath(inset)} fill={color} /></svg>
          : <Image source={inset ? NOTCH_FILL : NOTCH_LINE} tintColor={color} resizeMode="stretch" fadeDuration={0} style={styles.notchImage} />}
      </View>
      <View style={[side, { left: NOTCH_W / 2 - 1 }]} />
    </Animated.View>
  );
}

/** The dip drawn as a path, for web only: browsers tint images slightly off colour. Same geometry as the PNG masks. */
function notchPath(inset) {
  const c = NOTCH_W / 2, hole = 26, shoulder = 10; // radii of the dip and of the rounded edges beside it
  const r = hole + inset, f = shoulder - inset;
  const dy = shoulder - BALL_CY, d = Math.sqrt((hole + shoulder) ** 2 - dy ** 2);
  const tx = (d * r) / (hole + shoulder), ty = BALL_CY + (dy * r) / (hole + shoulder);
  return `M0 ${inset}H${c - d}A${f} ${f} 0 0 1 ${c - tx} ${ty}A${r} ${r} 0 0 0 ${c + tx} ${ty}A${f} ${f} 0 0 1 ${c + d} ${inset}H${NOTCH_W}V${BAR_H}H0Z`;
}

function TabIcon({ tab, active = false }) {
  return (
    <View>
      <Ionicons name={active ? tab.activeIcon || tab.icon : tab.icon} size={22} color={active ? C.accent : C.muted} />
      {tab.badge ? <View style={[styles.badge, { backgroundColor: C.heat.high, borderColor: C.card }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 520, height: BAR_H, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: PAD },
  ltr: { direction: 'ltr' }, // measured x positions count from the left in every language
  shape: { borderRadius: BAR_RADIUS },
  clip: { overflow: 'hidden' },
  inner: { position: 'absolute', left: 1, right: 1, top: 1, bottom: 1, borderRadius: BAR_RADIUS - 1 },
  innerOrigin: { position: 'absolute', left: -1, top: -1 },
  strip: { position: 'absolute', left: 0, top: 0, width: 0, height: BAR_H },
  notch: { position: 'absolute', left: -NOTCH_W / 2, top: 0, width: NOTCH_W, height: BAR_H },
  notchImage: { width: NOTCH_W, height: BAR_H },
  ball: {
    position: 'absolute', left: -BALL / 2, top: BALL_CY - BALL / 2, width: BALL, height: BALL,
    borderRadius: BALL / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -1, right: -3, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
});

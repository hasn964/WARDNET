// Small motion helpers shared across WardNet screens
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, LayoutAnimation, Platform, Pressable } from 'react-native';

export const NATIVE = Platform.OS !== 'web';

/** Call right before a state change that adds/removes/resizes views to animate the layout change. */
export const smooth = () => {
  if (Platform.OS !== 'web') LayoutAnimation.configureNext(LayoutAnimation.create(230, 'easeInEaseOut', 'opacity'));
};

/** Keeps a tab screen mounted while hidden; fades/slides it in each time it becomes active. */
export function ScreenFade({ active, children }) {
  const v = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    if (!active) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [active, v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  return (
    <Animated.View style={{ flex: 1, display: active ? 'flex' : 'none', opacity: v, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

/** Fades + slides its children in on mount. */
export function FadeIn({ delay = 0, from = 14, duration = 380, style, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE,
    }).start();
  }, [v, delay, duration]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Pressable that springs down slightly while pressed. */
export function ScalePress({ children, style, scaleTo = 0.96, ...props }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(v, { toValue: x, friction: 6, tension: 220, useNativeDriver: NATIVE }).start();
  return (
    <Pressable onPressIn={() => to(scaleTo)} onPressOut={() => to(1)} {...props}>
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Slides in from the right (dir = 1) or the left (dir = -1) on mount. Change its `key` to switch pages. */
export function SlideIn({ dir = 1, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [v]);
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [dir * 40, 0] });
  return <Animated.View style={{ opacity: v, transform: [{ translateX }] }}>{children}</Animated.View>;
}

/** Stagger delay for list item i (capped so long lists don't lag). */
export const stagger = (i, step = 60) => Math.min(i, 8) * step;

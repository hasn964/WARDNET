// Opening animation: digital rain gathers into the WARDNET wordmark, then fades to reveal the app.
// Tap anywhere to skip. With "reduce motion" on, only the finished wordmark is shown.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NATIVE } from '../motion';
import { colors } from '../theme';
import Formation, { TIMING } from './Formation';
import Rain from './Rain';

const FADE_MS = 300;
const STILL_MS = 800;

export default function Intro({ onDone }) {
  const { width, height } = useWindowDimensions();
  const [still, setStill] = useState(null); // null until the accessibility setting is known
  const time = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE })
      .start(() => onDone?.());
  }, [fade, onDone]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => setStill(false));
  }, []);

  useEffect(() => {
    if (still === null) return undefined;
    if (still) { time.setValue(TIMING.end); const id = setTimeout(finish, STILL_MS); return () => clearTimeout(id); }
    const run = Animated.timing(time, { toValue: TIMING.end, duration: TIMING.end, easing: Easing.linear, useNativeDriver: NATIVE });
    run.start(({ finished: done }) => { if (done) finish(); });
    return () => run.stop();
  }, [still, time, finish]);

  // the rain steps back once the word is there
  const rainOpacity = time.interpolate({ inputRange: [0, TIMING.formed - 500, TIMING.revealed, TIMING.end], outputRange: [1, 1, 0.45, 0.45] });
  const shade = time.interpolate({ inputRange: [0, TIMING.gather, TIMING.formed, TIMING.end], outputRange: [0, 0, 1, 1] });

  return (
    <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, opacity: fade, zIndex: 999, elevation: 999 }}>
      <Pressable onPress={finish} accessibilityRole="button" accessibilityLabel="WardNet" style={{ flex: 1 }}>
        {still === false && (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: rainOpacity }]}>
            <Rain width={width} height={height} />
          </Animated.View>
        )}
        {still !== null && <>
          {/* darkens the rain behind the word so it stays easy to read */}
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: height / 2 - 130, height: 260, opacity: shade }}>
            <LinearGradient colors={[`${colors.bg}00`, `${colors.bg}F0`, `${colors.bg}F0`, `${colors.bg}00`]} locations={[0, 0.32, 0.68, 1]} style={{ flex: 1 }} />
          </Animated.View>
          <Formation time={time} width={width} height={height} />
        </>}
        <View />
      </Pressable>
    </Animated.View>
  );
}

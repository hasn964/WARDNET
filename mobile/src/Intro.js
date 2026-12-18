// Opening animation: black screen, the app name is typed slowly in neon green with a blinking line,
// then it fades away to reveal the app (login window). Tap anywhere to skip.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { NATIVE } from './motion';
import { colors, fonts } from './theme';

const NAME = 'WARDNET';
const TYPE_MS = 260;   // time per letter (slow, typewriter feel)
const START_DELAY = 500;
const HOLD_MS = 900;   // pause after the last letter
const FADE_MS = 500;
const SIZE = 28;

export default function Intro({ onDone }) {
  const [count, setCount] = useState(0);
  const blink = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE })
      .start(() => onDone?.());
  };

  // blinking line (cursor)
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(blink, { toValue: 0, duration: 1, delay: 480, useNativeDriver: NATIVE }),
      Animated.timing(blink, { toValue: 1, duration: 1, delay: 480, useNativeDriver: NATIVE }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [blink]);

  // type the name one letter at a time, then hold and fade out
  useEffect(() => {
    let i = 0; let timer;
    const step = () => {
      i += 1; setCount(i);
      timer = setTimeout(i < NAME.length ? step : finish, i < NAME.length ? TYPE_MS : HOLD_MS);
    };
    timer = setTimeout(step, START_DELAY);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const glow = { color: colors.neon, fontFamily: fonts.pixel, fontSize: SIZE, letterSpacing: 3, textShadowColor: colors.neon, textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 } };

  return (
    <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', opacity: fade, zIndex: 999, elevation: 999 }}>
      <Pressable onPress={finish} accessibilityLabel="WardNet" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View>
          {/* invisible full word reserves the width so the text does not shift while typing */}
          <Text style={[glow, { opacity: 0 }]}>{NAME}</Text>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={glow}>{NAME.slice(0, count)}</Text>
            <Animated.View style={{ width: 4, height: SIZE + 8, marginLeft: 2, backgroundColor: colors.neon, opacity: blink, shadowColor: colors.neon, shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }} />
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

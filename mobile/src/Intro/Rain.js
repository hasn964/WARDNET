// Three depth layers of falling character streams. Each stream is one Text moved by the native driver.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { NATIVE } from '../motion';
import { colors, fonts } from '../theme';
import { randomChar } from './glyphs';

// far streams are small, dim and slow; near ones large, bright and fast
const LAYERS = [
  { size: 7, opacity: 0.22, speed: 240, gap: 30, length: 16 },
  { size: 9, opacity: 0.45, speed: 390, gap: 52, length: 13 },
  { size: 12, opacity: 0.8, speed: 560, gap: 104, length: 10 },
];

const Stream = React.memo(function Stream({ x, height, size, speed, length, startAfter }) {
  const [chars, setChars] = useState(() => Array.from({ length }, randomChar));
  const y = useRef(new Animated.Value(0)).current;
  const line = Math.round(size * 1.25);
  const tail = length * line;

  // one character changes every so often, so the stream feels alive
  useEffect(() => {
    const id = setInterval(() => setChars((old) => {
      const next = [...old];
      next[Math.floor(Math.random() * length)] = randomChar();
      return next;
    }), 110 + Math.random() * 160);
    return () => clearInterval(id);
  }, [length]);

  useEffect(() => {
    const travel = height + tail;
    const duration = (travel / (speed * (0.75 + Math.random() * 0.5))) * 1000;
    y.setValue(-tail);
    const loop = Animated.loop(Animated.timing(y, { toValue: height, duration, easing: Easing.linear, useNativeDriver: NATIVE }));
    const timer = setTimeout(() => loop.start(), startAfter);
    return () => { clearTimeout(timer); loop.stop(); };
  }, [y, height, tail, speed, startAfter]);

  return (
    <Animated.View style={{ position: 'absolute', left: x, top: 0, width: size * 1.2, transform: [{ translateY: y }] }}>
      {chars.map((c, i) => {
        const head = i === length - 1;
        return (
          <Text key={i} allowFontScaling={false} style={{
            fontFamily: fonts.pixel, fontSize: size, lineHeight: line, textAlign: 'center',
            color: head ? colors.text : colors.neon, opacity: head ? 1 : ((i + 1) / length) ** 1.6,
            ...(head && { textShadowColor: colors.neon, textShadowRadius: size * 0.7, textShadowOffset: { width: 0, height: 0 } }),
          }}>{c}</Text>
        );
      })}
    </Animated.View>
  );
});

function Layer({ layer, width, height, delay }) {
  const streams = useMemo(() => {
    const count = Math.max(3, Math.floor(width / layer.gap));
    const slot = width / count;
    // start times are spread out: a few streams first, then more and more
    return Array.from({ length: count }, (_, i) => ({ x: i * slot + Math.random() * (slot - layer.size), startAfter: delay + Math.random() ** 0.7 * 500 }));
  }, [layer, width, delay]);
  return (
    <View style={[StyleSheet.absoluteFill, { opacity: layer.opacity }]}>
      {streams.map((st, i) => <Stream key={i} {...st} height={height} size={layer.size} speed={layer.speed} length={layer.length} />)}
    </View>
  );
}

export default function Rain({ width, height }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {LAYERS.map((layer, i) => <Layer key={layer.size} layer={layer} width={width} height={height} delay={i * 100} />)}
    </View>
  );
}

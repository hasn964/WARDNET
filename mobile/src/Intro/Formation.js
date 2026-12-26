// Characters fall in, gather into the strokes of "WARDNET", then turn into a solid glowing wordmark.
// Everything follows one timeline value (ms), so the native driver runs the whole thing off the JS thread.
import React, { useMemo } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme';
import { HEIGHT, POINTS, randomChar, SEGMENTS, STROKE, WIDTH } from './glyphs';

export const TIMING = { gather: 300, formed: 1350, solid: 1420, revealed: 1750, end: 2050 };

const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const SAMPLES = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];

function Particle({ time, cell, left, top, from, start, arrive }) {
  const char = useMemo(randomChar, []);
  // fall straight down for a while, then curve into place
  const times = [0, start, ...SAMPLES.slice(1).map((p) => start + p * (arrive - start)), TIMING.end];
  const x = [from.x - left, from.x - left, ...SAMPLES.slice(1).map((p) => (from.x - left) * (1 - easeInOut(p))), 0];
  const y = [from.y - top - from.drop, from.y - top, ...SAMPLES.slice(1).map((p) => (from.y - top) * (1 - easeInOut(p))), 0];
  return (
    <Animated.Text allowFontScaling={false} style={{
      position: 'absolute', left, top, width: cell, height: cell * 1.25, textAlign: 'center',
      fontFamily: fonts.pixel, fontSize: cell, lineHeight: cell * 1.25, includeFontPadding: false,
      color: colors.neon, textShadowColor: colors.neon, textShadowRadius: cell * 0.7, textShadowOffset: { width: 0, height: 0 },
      opacity: time.interpolate({
        inputRange: [0, Math.max(1, start - 450), start, arrive, TIMING.solid, TIMING.revealed, TIMING.end],
        outputRange: [0, 0, 0.55, 1, 1, 0, 0],
      }),
      transform: [{ translateX: time.interpolate({ inputRange: times, outputRange: x }) }, { translateY: time.interpolate({ inputRange: times, outputRange: y }) }],
    }}>{char}</Animated.Text>
  );
}

export default function Formation({ time, width, height }) {
  // size of one unit of the letter grid
  const unit = Math.min((width * 0.62) / WIDTH, (height * 0.22) / HEIGHT, 3.8);
  const originX = (width - WIDTH * unit) / 2, originY = (height - HEIGHT * unit) / 2;
  const cell = Math.max(5, unit * 2.2); // size of a gathering character
  const thick = unit * STROKE;

  const particles = useMemo(() => POINTS.map(([px, py]) => {
    const left = originX + px * unit - cell / 2, top = originY + py * unit - cell * 0.625;
    const start = TIMING.gather + Math.random() * 300;
    return {
      key: `${px}-${py}`, left, top, start,
      arrive: start + 450 + Math.random() * (TIMING.formed - start - 450),
      from: { x: Math.random() * width, y: Math.random() * height * 0.75, drop: 80 + Math.random() * 180 },
    };
  }), [unit, cell, originX, originY, width, height]);

  const solid = time.interpolate({ inputRange: [0, TIMING.solid - 150, TIMING.revealed, TIMING.end], outputRange: [0, 0, 1, 1] });
  // one bright flash as the word locks in, settling to a soft halo
  const halo = time.interpolate({ inputRange: [0, TIMING.solid, TIMING.revealed - 100, TIMING.end], outputRange: [0, 0, 1, 0.45] });

  // each stroke is a rounded bar turned to its angle; rounded ends join them cleanly
  const strokes = (weight) => SEGMENTS.map(([x1, y1, x2, y2], i) => {
    const length = Math.hypot(x2 - x1, y2 - y1) * unit + weight;
    return (
      <View key={i} style={{
        position: 'absolute', width: length, height: weight, borderRadius: weight / 2, backgroundColor: colors.neon,
        left: originX + ((x1 + x2) / 2) * unit - length / 2, top: originY + ((y1 + y2) / 2) * unit - weight / 2,
        transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
      }} />
    );
  });
  // a layer fades as one picture, so overlapping bars do not show darker or lighter joints
  const layer = (weight, opacity) => <View needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, { opacity }]}>{strokes(weight)}</View>;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: halo }]}>
        {layer(thick * 3, 0.07)}
        {layer(thick * 1.8, 0.14)}
      </Animated.View>
      {particles.map(({ key, ...p }) => <Particle key={key} time={time} cell={cell} {...p} />)}
      <Animated.View needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, { opacity: solid }]}>{strokes(thick)}</Animated.View>
    </View>
  );
}

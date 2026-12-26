// Login background. Web: binary rain canvas + dotted world map with simulated cyber-attack arcs.
// Native (iOS/Android): binary rain built from animated text columns (no map). Attack data comes from ./attackData (simulated sample data).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, fonts, lightColors } from './theme';
import { ATTACKS, CITIES } from './attackData';
import { severityColor } from './Severity';

const W = 1000, H = 500;
const proj = ([lon, lat]) => [((lon + 180) / 360) * W, ((84 - lat) / 142) * H]; // lat 84 .. -58

// Rough continent outlines as [lon, lat] polygons; a dot grid is clipped to them.
const CONTINENTS = [
  [[-168,66],[-140,70],[-110,72],[-80,72],[-62,60],[-55,50],[-67,44],[-76,35],[-81,25],[-97,26],[-105,20],[-118,32],[-124,42],[-125,50],[-140,60],[-160,58]], // N. America
  [[-92,17],[-80,9],[-78,2],[-90,14]],                                                                                           // Central America
  [[-80,9],[-60,10],[-50,0],[-35,-6],[-40,-22],[-58,-38],[-68,-54],[-74,-45],[-72,-20],[-81,-5]],                               // S. America
  [[-55,60],[-20,65],[-20,82],[-60,82],[-70,76]],                                                                               // Greenland
  [[-10,36],[-9,43],[-2,48],[-5,54],[5,62],[20,70],[30,70],[40,66],[40,46],[28,41],[20,38],[12,38],[3,40]],                     // Europe
  [[-17,21],[-10,35],[10,37],[32,31],[43,12],[51,11],[40,-12],[35,-25],[20,-35],[12,-18],[9,4],[-8,4],[-17,14]],                // Africa
  [[28,41],[40,46],[60,70],[100,78],[140,72],[180,68],[165,58],[142,48],[130,35],[122,30],[120,22],[108,10],[100,2],[92,20],[80,8],[72,20],[58,24],[48,30],[36,36]], // Asia
  [[95,5],[120,0],[140,-8],[120,-9],[100,-4]],                                                                                  // Indonesia
  [[113,-22],[130,-12],[142,-11],[153,-27],[146,-39],[130,-32],[115,-34]],                                                       // Australia
  [[-6,50],[2,58],[-6,58]],                                                                                                     // Britain
  [[130,32],[141,38],[142,45],[137,36]],                                                                                        // Japan
];

function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const DOTS = (() => {
  const out = [];
  for (let lat = 80; lat >= -56; lat -= 2.6)
    for (let lon = -170; lon <= 178; lon += 2.6)
      if (CONTINENTS.some((p) => inside([lon, lat], p))) out.push(proj([lon, lat]));
  return out;
})();

const SEV = { HIGH: severityColor('HIGH'), MEDIUM: severityColor('MEDIUM'), LOW: severityColor('LOW'), BLOCKED: colors.neon };

const CSS = `
:root{--bg:${colors.bg};--surface:${colors.surface};--line:${colors.line};--neon:${colors.neon};--sev-low:${severityColor('LOW')};--sev-medium:${severityColor('MEDIUM')};--sev-high:${severityColor('HIGH')}}
@keyframes wn-flow{to{stroke-dashoffset:-60}}
@keyframes wn-ping{0%{transform:scale(1);opacity:.8}100%{transform:scale(4);opacity:0}}
@keyframes wn-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.wn-arc{animation:wn-flow 2.4s linear infinite}
.wn-ping{transform-box:fill-box;transform-origin:center;animation:wn-ping 2.4s ease-out infinite}
.wn-live{animation:wn-pulse 1.4s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.wn-arc,.wn-ping,.wn-live{animation:none!important}.wn-ping{opacity:0}}
`;

function BinaryRain({ light }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bg = light ? lightColors.bg : colors.bg, fg = light ? lightColors.neon : colors.neon;
    const fade = light ? 'rgba(248,248,248,0.08)' : 'rgba(15,15,15,0.08)';
    const SIZE = 16, STEP = 1 / 60; // columns advance in "rows per frame at 60fps", scaled by real elapsed time
    let cols = [], w = 0, h = 0, raf = 0, prev = 0;
    const setup = () => {
      const dpr = window.devicePixelRatio || 1;
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      cols = Array.from({ length: Math.ceil(w / SIZE) }, () => ({ y: Math.random() * h / SIZE, v: 0.12 + Math.random() * 0.3, ch: '0', n: 0 }));
      ctx.font = `${SIZE}px ${fonts.mono}, monospace`; ctx.textBaseline = 'top';
    };
    const draw = (t) => {
      const k = Math.min(3, (t - (prev || t - 16.7)) / 1000 / STEP); prev = t; // frame-rate independent, clamped after tab switches
      ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = fg; ctx.globalAlpha = 0.9;
      cols.forEach((c, i) => {
        const row = Math.floor(c.y);
        if (row !== c.n) { c.n = row; c.ch = Math.random() < 0.5 ? '0' : '1'; ctx.fillText(c.ch, i * SIZE, row * SIZE); } // draw each glyph once per row: smooth trails
        c.y += c.v * k;
        if (c.y * SIZE > h && Math.random() > 0.975) { c.y = 0; c.v = 0.12 + Math.random() * 0.3; }
      });
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    const staticFrame = () => { ctx.fillStyle = fg; for (let i = 0; i < cols.length; i++) for (let r = 0; r < 14; r++) { ctx.globalAlpha = Math.random() * 0.8; ctx.fillText(Math.random() < 0.5 ? '0' : '1', i * SIZE, Math.random() * h); } ctx.globalAlpha = 1; };
    const start = () => { if (!raf && !reduce) { prev = 0; raf = requestAnimationFrame(draw); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const onVis = () => (document.hidden ? stop() : start());
    const onResize = () => { setup(); if (reduce) staticFrame(); };
    setup(); if (reduce) staticFrame(); else start();
    document.addEventListener('visibilitychange', onVis); window.addEventListener('resize', onResize);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', onResize); };
  }, [light]);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 0, opacity: 0.35 }} />;
}

function AttackMap() {
  const arcs = useMemo(() => ATTACKS.map((a, i) => {
    const [x1, y1] = proj(CITIES[a.from].ll), [x2, y2] = proj(CITIES[a.to].ll);
    const lift = Math.max(40, Math.hypot(x2 - x1, y2 - y1) * 0.35);
    return { ...a, i, x1, y1, x2, y2, d: `M${x1},${y1} Q${(x1 + x2) / 2},${Math.min(y1, y2) - lift} ${x2},${y2}` };
  }), []);
  const nodes = useMemo(() => { const m = new Map(); arcs.forEach((a) => { m.set(a.from, [a.x1, a.y1, a.severity]); m.set(a.to, [a.x2, a.y2, a.severity]); }); return [...m]; }, [arcs]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ width: 'min(1100px, 130vw)', height: 'auto', opacity: 0.55 }}>
      <g fill="var(--neon)" opacity="0.35">{DOTS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.5" />)}</g>
      {arcs.map((a) => <path key={a.i} className="wn-arc" d={a.d} fill="none" stroke={SEV[a.severity]} strokeWidth="1.6" strokeDasharray="6 8" strokeLinecap="round" style={{ animationDelay: `${a.i * -0.4}s` }} />)}
      {nodes.map(([k, [x, y, sev]], i) => (
        <g key={k}><circle className="wn-ping" cx={x} cy={y} r="4" fill="none" stroke={SEV[sev]} strokeWidth="1.5" style={{ animationDelay: `${i * -0.3}s` }} /><circle cx={x} cy={y} r="3" fill={SEV[sev]} /></g>
      ))}
    </svg>
  );
}

function LiveFeed({ light }) {
  const [start, setStart] = useState(0);
  useEffect(() => { const id = setInterval(() => setStart((s) => (s + 1) % ATTACKS.length), 3200); return () => clearInterval(id); }, []);
  const rows = Array.from({ length: 5 }, (_, k) => ATTACKS[(start + k) % ATTACKS.length]);
  const mono = { fontFamily: `${fonts.mono}, monospace`, fontSize: 11, letterSpacing: 1 };
  return (
    <div style={{ position: 'absolute', left: 16, bottom: 16, maxWidth: 'calc(100% - 32px)', ...mono, color: light ? lightColors.muted : colors.muted }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: light ? lightColors.text : colors.text, marginBottom: 6 }}>
        <span className="wn-live" style={{ width: 8, height: 8, borderRadius: 4, background: colors.heat.high, display: 'inline-block' }} />LIVE ATTACKS
      </div>
      {rows.map((a, k) => (
        <div key={`${start}-${k}`} style={{ whiteSpace: 'nowrap', opacity: 1 - k * 0.17 }}>
          {a.type.padEnd(20, '\u00a0')} {a.from} &gt; {a.to} <span style={{ color: SEV[a.severity] }}>{a.severity}</span>
        </div>
      ))}
    </div>
  );
}

const ROWS = 14, GLYPH = 16;
const rand01 = () => (Math.random() < 0.5 ? '0' : '1');

// One falling column: a fixed string of 0/1 whose opacity ramps up to a bright neon head, translated down the screen.
function NativeColumn({ x, height, color, reduce }) {
  const y = useRef(new Animated.Value(0)).current;
  const chars = useMemo(() => Array.from({ length: ROWS }, rand01), []);
  useEffect(() => {
    if (reduce) { y.setValue(Math.random() * height); return undefined; }
    const run = () => {
      y.setValue(-ROWS * GLYPH);
      Animated.timing(y, { toValue: height, duration: (height / (40 + Math.random() * 70)) * 1000, easing: Easing.linear, useNativeDriver: true })
        .start(({ finished }) => { if (finished) run(); });
    };
    const id = setTimeout(run, Math.random() * 2500);
    return () => { clearTimeout(id); y.stopAnimation(); };
  }, [y, height, reduce]);
  return (
    <Animated.View style={{ position: 'absolute', left: x, top: 0, transform: [{ translateY: y }] }}>
      {chars.map((c, i) => (
        <Text key={i} style={{ fontFamily: fonts.mono, fontSize: GLYPH, lineHeight: GLYPH, color, opacity: i === ROWS - 1 ? 0.95 : ((i + 1) / ROWS) * 0.6 }}>{c}</Text>
      ))}
    </Animated.View>
  );
}

function NativeRain({ light }) {
  const { width, height } = useWindowDimensions();
  const [reduce, setReduce] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {}); }, []);
  const color = light ? lightColors.neon : colors.neon;
  const count = Math.ceil(width / (GLYPH + 4));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', opacity: 0.35 }]}>
      {Array.from({ length: count }, (_, i) => <NativeColumn key={i} x={i * (GLYPH + 4)} height={height} color={color} reduce={reduce} />)}
    </View>
  );
}

// Rendered by the login screen only.
export default function LoginBackdrop({ light = false }) {
  if (Platform.OS !== 'web') return <NativeRain light={light} />;
  return (
    <View pointerEvents="none" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 }}>
      <style>{CSS}</style>
      <BinaryRain light={light} />
      <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1, pointerEvents: 'none', overflow: 'hidden' }}>
        <AttackMap />
      </div>
      <div style={{ position: 'fixed', inset: 0, zIndex: 1, pointerEvents: 'none' }}><LiveFeed light={light} /></div>
    </View>
  );
}

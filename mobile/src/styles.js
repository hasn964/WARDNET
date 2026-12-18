// WardNet styles — built from src/theme.ts (black / slate / cyan brand). Rebuilt when dark/light mode changes.
import { Platform, StyleSheet } from 'react-native';
import { colors, fonts, lightColors, radius, shadow } from './theme';

/** '#RRGGBB' + 0..1 -> 'rgba(r,g,b,a)' so tints always derive from the brand palette. */
export const withAlpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Opaque blend of two '#RRGGBB' colours (t = share of b), for tile backgrounds that must not be see-through. */
export const mix = (a, b, t) => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = (sh) => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

// Room to leave at the bottom of scroll views so the floating tab bar doesn't cover content
export const TAB_BAR_SPACE = 104;

/** Danger-level colour for a threat level / priority label (LOW, MEDIUM, HIGH, CRITICAL). */
export const heatColor = (level) => {
  const l = String(level || '').toUpperCase();
  if (l === 'LOW') return C.heat.low;
  if (l === 'MEDIUM') return C.heat.medium;
  return C.heat.high; // HIGH, CRITICAL
};

// A fresh object per call (never mutated) so a frozen style object can't break theme switching.
export const getCardShadow = () => Platform.select({
  web: { boxShadow: themeMode === 'light' ? '0 6px 18px rgba(10,26,17,0.10)' : '0 10px 18px rgba(0,0,0,0.35)' },
  default: themeMode === 'light' ? { ...shadow, shadowOpacity: 0.12 } : { ...shadow },
});

const PALETTES = {
  dark: {
    bg: colors.bg, card: colors.surface, line: colors.line, text: colors.text, muted: colors.muted,
    inset: colors.surface2, accent: colors.neon, link: colors.neon, heat: colors.heat,
  },
  light: {
    bg: lightColors.bg, card: lightColors.surface, line: lightColors.line, text: lightColors.text, muted: lightColors.muted,
    inset: lightColors.surface2, accent: lightColors.neon, link: lightColors.neon, heat: lightColors.heat,
  },
};
export const bgFor = (mode) => PALETTES[mode].bg;

// C and s are mutable objects: setThemeMode() refills them in place so every screen picks up the new colours.
export const C = {};
export const s = {};
export let themeMode = 'dark';

function fillColors() {
  const p = PALETTES[themeMode];
  Object.assign(C, p, {
    onAccent: colors.ink,           // text/icons placed on a neon fill
    onMedia: colors.text,            // text/icons placed over photos, tiles and dark overlays
    scrim: withAlpha('#060A08', 0.35),
    scrimStrong: withAlpha('#060A08', 0.6),
    danger: p.heat.high,
    dangerBg: withAlpha(p.heat.high, 0.14),
    ok: p.heat.low,
    warn: p.heat.medium,
    accentSoft: withAlpha(p.accent, 0.16),
    magenta: p.heat.high,
    heat: p.heat,
  });
}

function build() {
  fillColors();
  const cardShadow = getCardShadow();
  const mono = { fontFamily: fonts.mono, textTransform: 'uppercase', letterSpacing: 1.5 };
  Object.assign(s, StyleSheet.create({
    app: { flex: 1, backgroundColor: C.bg },
    // 600 = X / Twitter timeline column width
    feed: { width: '100%', maxWidth: 600, borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.line, alignSelf: 'center', paddingBottom: 8 },

    // Rounded card post
    post: {
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.line,
      borderRadius: radius.lg,
      marginHorizontal: 14,
      marginBottom: 16,
      paddingBottom: 12,
      overflow: 'hidden',
      ...cardShadow,
    },
    ring: {
      padding: 2,
      borderRadius: 21,
      borderWidth: 2,
      borderColor: C.accent,
      marginRight: 10,
    },

    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      height: 56,
      backgroundColor: 'transparent',
    },
    brand: { color: C.text, fontSize: 24, fontWeight: '800', letterSpacing: -1 },
    eyebrow: { color: C.muted, fontSize: 10, ...mono },
    numeral: { color: C.accent, fontSize: 84, fontWeight: '800', lineHeight: 90, letterSpacing: -2 },
    rule: { height: 1, backgroundColor: C.line, marginVertical: 8 },
    deepCard: { backgroundColor: C.inset, borderRadius: radius.md, borderWidth: 1, borderColor: C.line, marginHorizontal: 12, marginVertical: 10, padding: 18 },
    onDeepText: { color: C.text, fontSize: 14, lineHeight: 20 },

    title: { color: C.text, fontSize: 20, fontWeight: '800', letterSpacing: -1, marginBottom: 4 },
    text: { color: C.text, fontSize: 14, lineHeight: 20 },
    strong: { color: C.text, fontSize: 14, fontWeight: '700' },
    muted: { color: C.muted, fontSize: 12, lineHeight: 17 },
    small: { color: C.muted, fontSize: 10, ...mono, letterSpacing: 1.5 },
    label: { color: C.muted, fontSize: 10, marginTop: 12, marginBottom: 6, marginLeft: 6, ...mono },
    mono: { color: C.muted, fontSize: 10, ...mono },

    row: { flexDirection: 'row', alignItems: 'center' },
    between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

    panel: {
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.line,
      borderRadius: radius.lg,
      marginHorizontal: 14,
      marginVertical: 10,
      ...cardShadow,
    },
    panelContent: { padding: 20 },

    avatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: C.inset,
      borderWidth: 2,
      borderColor: C.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: C.accent, fontWeight: '800', fontSize: 14 },

    badge: { backgroundColor: C.accent, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
    badgeText: { color: C.onAccent, fontSize: 10, ...mono, letterSpacing: 1.5 },

    // Primary button: the cyan gradient is drawn by <AccentFill/> (src/ui.js) inside this pill
    button: {
      backgroundColor: colors.neon,
      borderRadius: radius.pill,
      minHeight: 50,
      paddingVertical: 12,
      paddingHorizontal: 24,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 10,
      overflow: 'hidden',
    },
    buttonText: { color: C.onAccent, fontSize: 14, fontWeight: '800', fontFamily: fonts.heading },
    // Secondary button: transparent pill with a cyan outline
    outline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.accent },
    outlineText: { color: C.accent },

    input: {
      color: C.text,
      backgroundColor: C.inset,
      borderWidth: 1,
      borderColor: C.line,
      borderRadius: radius.md,
      ...Platform.select({ web: { outlineStyle: 'none', transition: 'border-color 120ms, box-shadow 120ms' }, default: {} }),
      minHeight: 50,
      paddingHorizontal: 20,
      paddingVertical: 10,
      fontSize: 15,
      marginBottom: 6,
    },
    area: { minHeight: 90, textAlignVertical: 'top', borderRadius: radius.md },

    warning: {
      color: C.danger,
      backgroundColor: C.dangerBg,
      borderWidth: 1,
      borderColor: C.danger,
      padding: 12,
      borderRadius: radius.md,
      marginHorizontal: 14,
      marginVertical: 8,
      overflow: 'hidden',
    },

    chip: {
      borderRadius: radius.pill,
      backgroundColor: C.inset,
      borderWidth: 1,
      borderColor: C.line,
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: 16,
      paddingVertical: 6,
      marginRight: 10,
      marginBottom: 6,
    },
    chipSelected: { backgroundColor: C.accent, borderColor: C.accent },
    chipLabel: { color: C.muted, fontSize: 10, ...mono, letterSpacing: 1.5 },
    chipLabelSelected: { color: C.onAccent },

    line: { height: 1, backgroundColor: C.line, marginVertical: 12 },

    // Old bottom-nav styles (no longer used on mobile; kept so nothing breaks)
    nav: { flexDirection: 'row', backgroundColor: C.card },
    navItem: { flex: 1, alignItems: 'center', paddingVertical: 8 },
    navLabel: { color: C.muted, fontSize: 11 },
    navSelected: { color: C.text, fontWeight: '800' },
  }));
}

export function setThemeMode(mode) {
  themeMode = PALETTES[mode] ? mode : 'dark';
  build();
}

build();

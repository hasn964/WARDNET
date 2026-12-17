// WardNet styles — navy / peach / crimson theme (rebuilt when dark/light mode changes)
import { StyleSheet } from 'react-native';
import { applyPalette, clayPressed, clayRaised, colors } from './theme';

// C and s are mutable objects: setThemeMode() refills them in place so every screen picks up the new colours.
export const C = {};
export const s = {};

function fillColors() {
  Object.assign(C, {
    bg: colors.ink,
    card: colors.navy,
    line: colors.slate,
    text: colors.text,
    muted: colors.textMuted,
    red: colors.crimson,
    wine: colors.wine,
    peach: colors.peach,
    onRed: '#FFFFFF',
    onPeach: colors.textOnPeach,
    deep: colors.deep,
    onDeep: colors.onDeep,
    // compatibility aliases
    ink: colors.text,
    white: colors.navy,
    green: colors.peach,
  });
}

function build() {
  fillColors();
  Object.assign(s, StyleSheet.create({
    app: { flex: 1, backgroundColor: C.bg },
    // 470 = Instagram's post column width
    feed: { width: '100%', maxWidth: 470, alignSelf: 'center', paddingBottom: 8 },

    // Edge-to-edge Instagram-style post
    post: {
      backgroundColor: 'transparent',
      borderBottomWidth: 1,
      borderBottomColor: C.line,
      paddingBottom: 12,
      marginBottom: 6,
    },
    ring: {
      padding: 2,
      borderRadius: 21,
      borderWidth: 2,
      borderColor: C.red,
      marginRight: 10,
    },

    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      height: 52,
      backgroundColor: 'transparent',
      borderBottomWidth: 1,
      borderBottomColor: C.text,
    },
    brand: { color: C.text, fontSize: 20, fontWeight: '700', letterSpacing: 0.6 },
    eyebrow: { color: C.text, fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
    numeral: { color: C.red, fontSize: 84, fontWeight: '300', lineHeight: 90, letterSpacing: -2 },
    rule: { height: 1, backgroundColor: C.text, opacity: 0.55, marginVertical: 8 },
    deepCard: { backgroundColor: C.deep, borderRadius: 32, marginHorizontal: 12, marginVertical: 10, padding: 18, ...clayRaised(8) },
    onDeepText: { color: C.onDeep, fontSize: 14, lineHeight: 20 },

    title: { color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 4 },
    text: { color: C.text, fontSize: 14, lineHeight: 20 },
    strong: { color: C.text, fontSize: 14, fontWeight: '700' },
    muted: { color: C.muted, fontSize: 12, lineHeight: 17 },
    small: { color: C.muted, fontSize: 12 },
    label: { color: C.muted, fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 4 },

    row: { flexDirection: 'row', alignItems: 'center' },
    between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

    panel: {
      backgroundColor: C.card,
      borderRadius: 32,
      marginHorizontal: 14,
      marginVertical: 10,
      ...clayRaised(8),
    },
    panelContent: { padding: 14 },

    avatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: C.wine,
      borderWidth: 2,
      borderColor: C.peach,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: C.peach, fontWeight: '800', fontSize: 14 },

    badge: { backgroundColor: C.peach, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    badgeText: { color: C.onPeach, fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },

    button: {
      backgroundColor: C.red,
      borderRadius: 26,
      minHeight: 48,
      paddingVertical: 12,
      paddingHorizontal: 22,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 10,
      ...clayRaised(5),
    },
    buttonText: { color: C.onRed, fontSize: 14, fontWeight: '700' },
    outline: { backgroundColor: 'transparent', borderWidth: 0, borderTopWidth: 1, borderRadius: 0, borderColor: C.text, paddingHorizontal: 2 },
    outlineText: { color: C.red },

    input: {
      color: C.text,
      borderRadius: 20,
      minHeight: 48,
      paddingHorizontal: 18,
      paddingVertical: 10,
      fontSize: 15,
      marginBottom: 6,
      ...clayPressed(5),
    },
    area: { minHeight: 90, textAlignVertical: 'top' },

    warning: {
      color: C.peach,
      backgroundColor: C.wine,
      padding: 12,
      borderRadius: 12,
      marginHorizontal: 14,
      marginVertical: 8,
      overflow: 'hidden',
    },

    chip: {
      borderRadius: 999,
      backgroundColor: C.bg,
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: 16,
      paddingVertical: 6,
      marginRight: 10,
      marginBottom: 6,
      ...clayRaised(4),
    },
    chipSelected: { backgroundColor: C.red },
    chipLabel: { color: C.muted, fontSize: 12, fontWeight: '700' },
    chipLabelSelected: { color: C.onRed },

    line: { height: 1, backgroundColor: C.line, marginVertical: 12 },

    // Old bottom-nav styles (no longer used on mobile; kept so nothing breaks)
    nav: { flexDirection: 'row', backgroundColor: C.card },
    navItem: { flex: 1, alignItems: 'center', paddingVertical: 8 },
    navLabel: { color: C.muted, fontSize: 11 },
    navSelected: { color: C.text, fontWeight: '800' },
  }));
}

export function setThemeMode(mode) {
  applyPalette(mode);
  build();
}

build();

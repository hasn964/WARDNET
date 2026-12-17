// WardNet theme — gunmetal night / fog silver / electric blue, in dark and light variants
import { Platform } from 'react-native';

export const palettes = {
  dark: {
    // Claymorphism: background and cards share ONE surface colour; depth comes from paired shadows
    ink: '#1C242D',     // app background (gunmetal night)
    navy: '#1C242D',    // cards (same surface as the background)
    shadowDark: '#10151A',
    shadowLight: '#2A3541',
    inset: '#171E26',   // pressed-in fields
    slate: '#313C48',   // borders, inputs, inactive
    peach: '#3D8BFF',   // accent, verified, badges (electric blue)
    crimson: '#1F6FFF', // primary actions, alerts (electric blue)
    wine: '#16294A',    // alert media backgrounds
    text: '#E4E8EC',    // fog silver
    textMuted: '#9AA5B1',
    textOnPeach: '#0B1118',
    deep: '#242D37',    // dark rounded feature cards
    onDeep: '#E4E8EC',
  },
  light: {
    ink: '#E4E8EC',     // fog silver
    navy: '#E4E8EC',    // same surface as the background (clay)
    shadowDark: '#BCC3CB',
    shadowLight: '#FFFFFF',
    inset: '#DADFE5',
    slate: '#CBD2D9',
    peach: '#0A5CFF',
    crimson: '#0A5CFF',
    wine: '#D6E4FF',
    text: '#12171D',
    textMuted: '#546170',
    textOnPeach: '#FFFFFF',
    deep: '#2B333C',
    onDeep: '#E4E8EC',
  },
};

// Mutable: always holds the active palette (see applyPalette)
export const colors = { ...palettes.dark };
export const applyPalette = (mode) => Object.assign(colors, palettes[mode] || palettes.dark);

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

// Room to leave at the bottom of scroll views so the floating tab bar doesn't cover content
export const TAB_BAR_SPACE = 104;

// Clay depth. The web build gets true paired shadows (and inset shadows); native can only draw one drop
// shadow, so a light 1px edge on the top-left stands in for the highlight and pressed fields use a darker fill.
// Both read the active palette when called, so call them while building styles or rendering.
export const clayRaised = (d = 8) => (Platform.OS === 'web'
  ? { boxShadow: `${d}px ${d}px ${d * 2}px ${colors.shadowDark}, -${d}px -${d}px ${d * 2}px ${colors.shadowLight}` }
  : {
      shadowColor: colors.shadowDark,
      shadowOpacity: 0.9,
      shadowRadius: d * 1.5,
      shadowOffset: { width: d, height: d },
      elevation: Math.round(d * 1.5),
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderTopColor: colors.shadowLight,
      borderLeftColor: colors.shadowLight,
    });

export const clayPressed = (d = 5) => (Platform.OS === 'web'
  ? { backgroundColor: colors.navy, boxShadow: `inset ${d}px ${d}px ${d * 2}px ${colors.shadowDark}, inset -${d}px -${d}px ${d * 2}px ${colors.shadowLight}` }
  : {
      backgroundColor: colors.inset,
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderTopColor: colors.shadowDark,
      borderLeftColor: colors.shadowDark,
      borderBottomWidth: 1,
      borderRightWidth: 1,
      borderBottomColor: colors.shadowLight,
      borderRightColor: colors.shadowLight,
    });

export const shadow = Platform.select({
  web: { boxShadow: '0 10px 30px rgba(0,0,0,0.45)' },
  default: {
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
});

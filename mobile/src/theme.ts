// WardNet "Cyber Green" theme — the single source of truth for colours, radius, spacing and fonts.
// (Web mirror of these tokens lives in index.html / LoginBackdrop as CSS variables.)
export const colors = {
  bg: '#060A08',          // app background
  surface: '#0D1411',     // cards, navbar, sidebar
  surface2: '#131E19',    // inputs, chips, table rows
  line: '#1F3028',        // borders, dividers
  neon: '#19E27A',        // brand, primary buttons, links, active state
  neonPressed: '#0F9F57',
  ink: '#04110A',         // text on neon buttons
  text: '#E6F5EC',
  muted: '#8AA596',       // secondary text
  // severity (heat-high also = errors / danger)
  heat: { low: '#F5D547', medium: '#FF9F43', high: '#FF5A5F' },
};

// Light variant of the same palette (used when the user switches to light mode)
export const lightColors = {
  bg: '#F1F7F3', surface: '#FFFFFF', surface2: '#E7F0EA', line: '#CBDDD2',
  neon: '#0B8A4A',        // darker green so links/outlines keep contrast on white
  text: '#0A1A11', muted: '#4A6355',
  // severity colours darkened so badges/text stay readable on white
  heat: { low: '#8A6D00', medium: '#B85A00', high: '#D8343A' },
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const fonts = {
  heading: 'SpaceGrotesk_700Bold',
  bodyBold: 'SpaceGrotesk_500Medium',
  body: 'SpaceGrotesk_400Regular',
  mono: 'JetBrainsMono_400Regular',     // labels, numbers, IPs, logs, tables
  monoBold: 'JetBrainsMono_700Bold',
  pixel: 'PressStart2P_400Regular',     // "WARDNET" wordmark only
};

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.35,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8,
};

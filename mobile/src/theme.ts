// WardNet green and black theme (#0F0F0F #202020 #5DD62C #337418 #F8F8F8) — the single source of truth for colours, radius, spacing and fonts.
// (Web mirror of these tokens lives in index.html / LoginBackdrop as CSS variables.)
export const colors = {
  bg: '#0F0F0F',          // app background
  surface: '#202020',     // cards, navbar, sidebar
  surface2: '#2B2B2B',    // inputs, chips, table rows
  line: '#3A3A3A',        // borders, dividers
  neon: '#5DD62C',        // brand, primary buttons, links, active state
  neonPressed: '#337418',
  ink: '#0F0F0F',         // text on neon buttons
  text: '#F8F8F8',
  muted: '#A6A6A6',       // secondary text
  // severity (heat-high also = errors / danger)
  heat: { low: '#F5D547', medium: '#FF9F43', high: '#FF5A5F' },
};

// Light variant of the same palette (used when the user switches to light mode)
export const lightColors = {
  bg: '#F8F8F8', surface: '#FFFFFF', surface2: '#EEEEEE', line: '#D6D6D6',
  neon: '#337418',        // darker green so links/outlines keep contrast on white
  ink: '#F8F8F8',         // text on the darker green
  text: '#0F0F0F', muted: '#595959',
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

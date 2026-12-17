export const colors = {
  black: '#05080B',   // base: main dark background
  slate: '#0E1A24',   // depth: cards, inputs, tab bar
  cyan: '#00B4F0',    // accent: buttons, active icons, links, highlights
  white: '#FFFFFF',   // text + light surfaces
  cyanLight: '#4DD2FF',
  textMuted: '#8FA3B3',
  border: 'rgba(255,255,255,0.08)',
  magenta: '#B0006E', // tiny punctuation accent only (dot, badge), never large areas
  // semantic danger levels for scam reports (keep readable on dark)
  heat: { low: '#2EE6A6', medium: '#FFC24D', high: '#FF5D5D' },
};

export const gradients = {
  brand: ['#05080B', '#0E1A24', '#00B4F0', '#FFFFFF'],
  header: ['#0E1A24', '#05080B'],
  accent: ['#4DD2FF', '#00B4F0', '#0090C8'],
  lightBg: ['#F4FAFF', '#BDE6FA', '#7FD3F7'],
};

export const radius = { sm: 12, md: 20, lg: 28, pill: 999 };

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

export const fonts = {
  heading: 'Inter_800ExtraBold', // tight tracking, bold
  body: 'Inter_400Regular',
  bodyBold: 'Inter_600SemiBold',
  mono: 'IBMPlexMono_400Regular', // small uppercase labels with letter spacing
};

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.35,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8,
};

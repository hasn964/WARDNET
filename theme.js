// WardNet theme — navy / peach / crimson palette
import { Platform, StyleSheet } from 'react-native';

export const colors = {
  // Palette
  ink: '#161E2F',     // app background
  navy: '#242F49',    // cards, tab bar
  slate: '#384358',   // borders, inputs, inactive
  peach: '#FFA586',   // accent, verified, badges
  crimson: '#B51A2B', // primary actions, active tab, alerts
  wine: '#541A2E',    // danger / rejected backgrounds

  // Text
  text: '#F5F1EE',
  textMuted: '#A3ACBF',
  textOnPeach: '#161E2F',
};

export const status = {
  PENDING: { bg: colors.slate, fg: colors.text },
  VERIFIED: { bg: colors.peach, fg: colors.textOnPeach },
  REJECTED: { bg: colors.wine, fg: colors.peach },
};

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

// Room to leave at the bottom of scroll views so the floating tab bar doesn't cover content
export const TAB_BAR_SPACE = 112;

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

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  content: { padding: space.lg, paddingBottom: TAB_BAR_SPACE },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    paddingBottom: space.md,
  },
  brand: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: 0.3 },
  brandAccent: { color: colors.peach },

  title: { color: colors.text, fontSize: 20, fontWeight: '700', marginBottom: space.sm },
  subtitle: { color: colors.textMuted, fontSize: 14, marginBottom: space.md },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.textMuted, fontSize: 13 },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 },

  card: {
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    padding: space.lg,
    marginBottom: space.lg,
    borderWidth: 1,
    borderColor: colors.slate,
  },
  // Verified official alert: crimson edge
  alertCard: {
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    padding: space.lg,
    marginBottom: space.lg,
    borderLeftWidth: 5,
    borderLeftColor: colors.crimson,
  },
  cardImage: { width: '100%', aspectRatio: 1, borderRadius: radius.md, marginVertical: space.md, backgroundColor: colors.slate },

  row: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.wine, alignItems: 'center', justifyContent: 'center',
    marginRight: space.md, borderWidth: 2, borderColor: colors.peach,
  },
  avatarText: { color: colors.peach, fontWeight: '800' },

  input: {
    backgroundColor: colors.ink,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.slate,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: 13,
    fontSize: 15,
    marginBottom: space.md,
  },
  inputFocused: { borderColor: colors.peach },

  button: {
    backgroundColor: colors.crimson,
    borderRadius: radius.pill,
    paddingVertical: 14,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    marginTop: space.sm,
  },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  buttonSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: colors.peach,
    borderRadius: radius.pill,
    paddingVertical: 13,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    marginTop: space.sm,
  },
  buttonSecondaryText: { color: colors.peach, fontSize: 16, fontWeight: '700' },
  buttonDanger: {
    backgroundColor: colors.wine,
    borderRadius: radius.pill,
    paddingVertical: 14,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    marginTop: space.sm,
  },
  buttonDisabled: { opacity: 0.5 },

  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  chipText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },

  error: { color: colors.peach, backgroundColor: colors.wine, padding: space.md, borderRadius: radius.md, marginBottom: space.md },
  divider: { height: 1, backgroundColor: colors.slate, marginVertical: space.md },
});

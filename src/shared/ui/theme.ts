import type { TextStyle, ViewStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  tabBarBg: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  primaryBorder: string;
  primaryText: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  accentText: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderFocused: string;
  danger: string;
  dangerText: string;
  dangerSoft: string;
  dangerBorder: string;
  dangerBorderStrong: string;
  onDanger: string;
  success: string;
  successText: string;
  successSoft: string;
  successBorder: string;
  warningSoft: string;
  warningBorder: string;
  warningText: string;
  timerCard: string;
  timerCardBorder: string;
  timerCardLabel: string;
  timerCardText: string;
  timerCardAccent: string;
  videoTile: string;
  videoTileBorder: string;
  videoTileSpeaking: string;
  videoTileOverlay: string;
  videoTileAvatarBg: string;
  videoTilePaused: string;
  videoTileMic: string;
  videoTileVoteBg: string;
  switchTrackOff: string;
  switchThumb: string;
  chatSelfSubtext: string;
  skeletonHighlight: string;
  modalScrim: string;
  shadow: string;
  videoTileAccentWarm: string;
  videoTileSageBg: string;
  videoTileSageBorder: string;
  videoTileWarmBg: string;
  videoTileWarmBorder: string;
  videoTileStatusBg: string;
  videoTileStatusBorder: string;
  videoTileVoteBorder: string;
  videoTileAlertText: string;
}

/** Crisp Study Desk (Light) palette — clean paper canvas, deep teal focus, warm streak accent. */
export const lightColors: ThemeColors = {
  background: '#F4F6F8',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EBEEF2',
  tabBarBg: '#FFFFFF',
  primary: '#0F6B63',
  primaryPressed: '#0B544E',
  primarySoft: '#E6F5F3',
  primaryBorder: '#AEE0D8',
  primaryText: '#0D5E57',
  onPrimary: '#FFFFFF',
  accent: '#EA580C',
  accentSoft: '#FFF1E8',
  accentBorder: '#FBCFB5',
  accentText: '#C2410C',
  text: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#5B6472',
  border: '#E2E7EE',
  borderFocused: '#0F6B63',
  danger: '#B91C1C',
  dangerText: '#991B1B',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  dangerBorderStrong: '#F87171',
  onDanger: '#FFFFFF',
  success: '#15803D',
  successText: '#166534',
  successSoft: '#ECFDF5',
  successBorder: '#A7F3D0',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#854D0E',
  timerCard: '#0F131A',
  timerCardBorder: '#232B38',
  timerCardLabel: '#94A3B8',
  timerCardText: '#F8FAFC',
  timerCardAccent: '#2DD4BF',
  videoTile: '#11151D',
  videoTileBorder: '#232B38',
  videoTileSpeaking: '#2DD4BF',
  videoTileOverlay: 'rgba(11, 13, 17, 0.84)',
  videoTileAvatarBg: '#1B2230',
  videoTilePaused: '#CBD5E1',
  videoTileMic: '#2DD4BF',
  videoTileVoteBg: 'rgba(185, 28, 28, 0.92)',
  switchTrackOff: '#CBD5E1',
  switchThumb: '#FFFFFF',
  chatSelfSubtext: '#CCFBF1',
  skeletonHighlight: '#E2E8F0',
  modalScrim: 'rgba(11, 13, 17, 0.62)',
  shadow: '#0F172A',
  videoTileAccentWarm: '#FB923C',
  videoTileSageBg: 'rgba(45, 212, 191, 0.14)',
  videoTileSageBorder: 'rgba(45, 212, 191, 0.36)',
  videoTileWarmBg: 'rgba(251, 146, 60, 0.16)',
  videoTileWarmBorder: 'rgba(251, 146, 60, 0.38)',
  videoTileStatusBg: 'rgba(19, 23, 30, 0.88)',
  videoTileStatusBorder: 'rgba(248, 250, 252, 0.14)',
  videoTileVoteBorder: 'rgba(252, 165, 165, 0.42)',
  videoTileAlertText: '#FCA5A5',
};

/** Obsidian Focus Studio (Dark) palette — deep matte dark surfaces with luminous teal & flame indicators. */
export const darkColors: ThemeColors = {
  background: '#0B0D11',
  surface: '#13171E',
  surfaceElevated: '#1A202B',
  surfaceMuted: '#1B212C',
  tabBarBg: '#10141B',
  primary: '#0E6F67',
  primaryPressed: '#0B5952',
  primarySoft: '#102A29',
  primaryBorder: '#1E524E',
  primaryText: '#2DD4BF',
  onPrimary: '#F8FAFC',
  accent: '#F97316',
  accentSoft: '#2B1910',
  accentBorder: '#6B3417',
  accentText: '#FB923C',
  text: '#F5F7FA',
  textSecondary: '#A8B2C1',
  textMuted: '#8B95A5',
  border: '#232B38',
  borderFocused: '#2DD4BF',
  danger: '#B91C1C',
  dangerText: '#FCA5A5',
  dangerSoft: '#2A1215',
  dangerBorder: '#662125',
  dangerBorderStrong: '#992D32',
  onDanger: '#F8FAFC',
  success: '#15803D',
  successText: '#6EE7B7',
  successSoft: '#0F261A',
  successBorder: '#1D593A',
  warningSoft: '#291E0D',
  warningBorder: '#634818',
  warningText: '#FCD34D',
  timerCard: '#13171E',
  timerCardBorder: '#232B38',
  timerCardLabel: '#94A3B8',
  timerCardText: '#F8FAFC',
  timerCardAccent: '#2DD4BF',
  videoTile: '#13171E',
  videoTileBorder: '#232B38',
  videoTileSpeaking: '#2DD4BF',
  videoTileOverlay: 'rgba(11, 13, 17, 0.86)',
  videoTileAvatarBg: '#1B2230',
  videoTilePaused: '#CBD5E1',
  videoTileMic: '#2DD4BF',
  videoTileVoteBg: 'rgba(185, 28, 28, 0.92)',
  switchTrackOff: '#2D3646',
  switchThumb: '#F8FAFC',
  chatSelfSubtext: '#CCFBF1',
  skeletonHighlight: '#242C3A',
  modalScrim: 'rgba(6, 8, 12, 0.72)',
  shadow: '#000000',
  videoTileAccentWarm: '#FB923C',
  videoTileSageBg: 'rgba(45, 212, 191, 0.14)',
  videoTileSageBorder: 'rgba(45, 212, 191, 0.36)',
  videoTileWarmBg: 'rgba(251, 146, 60, 0.16)',
  videoTileWarmBorder: 'rgba(251, 146, 60, 0.38)',
  videoTileStatusBg: 'rgba(19, 23, 30, 0.88)',
  videoTileStatusBorder: 'rgba(248, 250, 252, 0.14)',
  videoTileVoteBorder: 'rgba(252, 165, 165, 0.42)',
  videoTileAlertText: '#FCA5A5',
};

/** Default static alias kept for backward compatibility outside React trees. */
export const colors = lightColors;

/** Resolves the effective appearance mode from the user's stored preference and OS setting. */
export function resolveThemeMode(
  mode: ThemeMode,
  systemScheme: string | null | undefined,
): ResolvedTheme {
  if (mode === 'dark' || mode === 'light') {
    return mode;
  }
  return systemScheme === 'dark' ? 'dark' : 'light';
}

export function getThemeColors(resolved: ResolvedTheme): ThemeColors {
  return resolved === 'dark' ? darkColors : lightColors;
}

/** Strict 4pt / 8pt spacing scale. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Crisp rounded geometry across Bento cards (18), controls (12), and pills (999). */
export const radii = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 22,
  pill: 999,
  full: 999,
} as const;

/** Reusable tabular numeric alignment preset for timers, streaks, sleep hours, and scores. */
export const tabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

/** High-legibility productivity typography scale with hero timer numbers. */
export const typography = {
  heroTimer: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '700',
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  } satisfies TextStyle,
  display: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
  } satisfies TextStyle,
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
  } satisfies TextStyle,
  heading: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    letterSpacing: -0.2,
  } satisfies TextStyle,
  
  subheading: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  } satisfies TextStyle,
  body: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400',
  } satisfies TextStyle,
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: 0.1,
  } satisfies TextStyle,
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  } satisfies TextStyle,
  metric: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  } satisfies TextStyle,
  tabular: tabularNums,
} as const;

/** Hairline border widths and flat focus-studio surface builders. */
export const hairline = {
  width: 1,
  focusWidth: 1.5,
  card(themeColors: ThemeColors): ViewStyle {
    return {
      backgroundColor: themeColors.surface,
      borderWidth: 1,
      borderColor: themeColors.border,
      borderRadius: radii.lg,
      elevation: 0,
      shadowOpacity: 0,
    };
  },
  mutedCard(themeColors: ThemeColors): ViewStyle {
    return {
      backgroundColor: themeColors.surfaceMuted,
      borderWidth: 1,
      borderColor: themeColors.border,
      borderRadius: radii.lg,
      elevation: 0,
      shadowOpacity: 0,
    };
  },
  divider(themeColors: ThemeColors): ViewStyle {
    return {
      height: 1,
      backgroundColor: themeColors.border,
    };
  },
} as const;
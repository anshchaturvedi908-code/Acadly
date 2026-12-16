import type { TextStyle, ViewStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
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

/** Warm Stationery (Light) palette with alabaster canvas and forest-teal & terracotta inks. */
export const lightColors: ThemeColors = {
  background: '#F7F5F0',
  surface: '#FFFFFF',
  surfaceMuted: '#EFECE6',
  primary: '#1A5F52',
  primaryPressed: '#144A40',
  primarySoft: '#E7F2EF',
  primaryBorder: '#B7D5CE',
  primaryText: '#1A5F52',
  onPrimary: '#FBF9F5',
  accent: '#B8562E',
  accentSoft: '#FBEFE9',
  accentBorder: '#ECC7B6',
  accentText: '#99421E',
  text: '#18181B',
  textSecondary: '#57534E',
  textMuted: '#68635D',
  border: '#E4E0D8',
  borderFocused: '#1A5F52',
  danger: '#B42318',
  dangerText: '#9E1F16',
  dangerSoft: '#FDF1F0',
  dangerBorder: '#F2C6C2',
  dangerBorderStrong: '#E49A93',
  onDanger: '#FBF9F5',
  success: '#1E6F49',
  successText: '#17593A',
  successSoft: '#EBF5EF',
  successBorder: '#B8DBC5',
  warningSoft: '#FBF3E4',
  warningBorder: '#E8D2A6',
  warningText: '#7C4A0E',
  timerCard: '#181B1F',
  timerCardBorder: '#2C313A',
  timerCardLabel: '#A1A1AA',
  timerCardText: '#F4F4F5',
  timerCardAccent: '#4CC9B0',
  videoTile: '#181B1F',
  videoTileBorder: '#2C313A',
  videoTileSpeaking: '#4CC9B0',
  videoTileOverlay: 'rgba(16, 18, 20, 0.84)',
  videoTileAvatarBg: '#21252B',
  videoTilePaused: '#D4D4D8',
  videoTileMic: '#4CC9B0',
  videoTileVoteBg: 'rgba(180, 35, 24, 0.92)',
  switchTrackOff: '#D6D1C7',
  switchThumb: '#FFFFFF',
  chatSelfSubtext: '#D5EBE6',
  skeletonHighlight: '#E5E0D6',
  modalScrim: 'rgba(16, 18, 20, 0.56)',
  shadow: '#18181B',
  videoTileAccentWarm: '#E88B5A',
  videoTileSageBg: 'rgba(76, 201, 176, 0.14)',
  videoTileSageBorder: 'rgba(76, 201, 176, 0.34)',
  videoTileWarmBg: 'rgba(232, 139, 90, 0.16)',
  videoTileWarmBorder: 'rgba(232, 139, 90, 0.36)',
  videoTileStatusBg: 'rgba(33, 37, 43, 0.86)',
  videoTileStatusBorder: 'rgba(244, 244, 245, 0.14)',
  videoTileVoteBorder: 'rgba(245, 139, 132, 0.38)',
  videoTileAlertText: '#F58B84',
};

/** Quiet Studio (Dark) palette with layered slate tonal surfaces and luminous sage-teal accents. */
export const darkColors: ThemeColors = {
  background: '#101214',
  surface: '#181B1F',
  surfaceMuted: '#21252B',
  primary: '#1B6456',
  primaryPressed: '#155045',
  primarySoft: '#152B27',
  primaryBorder: '#29524A',
  primaryText: '#4CC9B0',
  onPrimary: '#F4F4F5',
  accent: '#E88B5A',
  accentSoft: '#2D1E17',
  accentBorder: '#643B28',
  accentText: '#E88B5A',
  text: '#F4F4F5',
  textSecondary: '#A1A1AA',
  textMuted: '#8B919A',
  border: '#2C313A',
  borderFocused: '#4CC9B0',
  danger: '#B42318',
  dangerText: '#F58B84',
  dangerSoft: '#2D1617',
  dangerBorder: '#66282A',
  dangerBorderStrong: '#8F3639',
  onDanger: '#F4F4F5',
  success: '#247A52',
  successText: '#6BD1A0',
  successSoft: '#13291F',
  successBorder: '#265942',
  warningSoft: '#2B2112',
  warningBorder: '#634A1F',
  warningText: '#E8B666',
  timerCard: '#181B1F',
  timerCardBorder: '#2C313A',
  timerCardLabel: '#A1A1AA',
  timerCardText: '#F4F4F5',
  timerCardAccent: '#4CC9B0',
  videoTile: '#181B1F',
  videoTileBorder: '#2C313A',
  videoTileSpeaking: '#4CC9B0',
  videoTileOverlay: 'rgba(16, 18, 20, 0.86)',
  videoTileAvatarBg: '#21252B',
  videoTilePaused: '#D4D4D8',
  videoTileMic: '#4CC9B0',
  videoTileVoteBg: 'rgba(180, 35, 24, 0.92)',
  switchTrackOff: '#353B45',
  switchThumb: '#F4F4F5',
  chatSelfSubtext: '#D1EAE4',
  skeletonHighlight: '#2B303A',
  modalScrim: 'rgba(16, 18, 20, 0.56)',
  shadow: '#101214',
  videoTileAccentWarm: '#E88B5A',
  videoTileSageBg: 'rgba(76, 201, 176, 0.14)',
  videoTileSageBorder: 'rgba(76, 201, 176, 0.34)',
  videoTileWarmBg: 'rgba(232, 139, 90, 0.16)',
  videoTileWarmBorder: 'rgba(232, 139, 90, 0.36)',
  videoTileStatusBg: 'rgba(33, 37, 43, 0.86)',
  videoTileStatusBorder: 'rgba(244, 244, 245, 0.14)',
  videoTileVoteBorder: 'rgba(245, 139, 132, 0.38)',
  videoTileAlertText: '#F58B84',
};

/** Default static alias kept for backward compatibility outside React trees. */
export const colors = lightColors;

/**
 * Resolves the effective appearance mode from the user's stored preference and OS setting.
 */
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

/** Consistent border radius tokens across stationery cards (16), controls (12), and pills (999). */
export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
  full: 999,
} as const;

/** Reusable tabular numeric alignment preset for timers, streaks, sleep hours, and scores. */
export const tabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

/** Cohesive editorial typography tokens anchored on crisp contrast and generous leading. */
export const typography = {
  display: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.6,
  } satisfies TextStyle,
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.4,
  } satisfies TextStyle,
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.2,
  } satisfies TextStyle,
  subheading: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  } satisfies TextStyle,
  body: {
    fontSize: 15,
    lineHeight: 22,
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
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  } satisfies TextStyle,
  tabular: tabularNums,
} as const;

/** Hairline border widths and flat stationery surface builders replacing drop shadows. */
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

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
}

export const lightColors: ThemeColors = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  primarySoft: '#EFF6FF',
  primaryBorder: '#BFDBFE',
  primaryText: '#2563EB',
  onPrimary: '#FFFFFF',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  border: '#E2E8F0',
  borderFocused: '#2563EB',
  danger: '#DC2626',
  dangerText: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  dangerBorderStrong: '#FCA5A5',
  onDanger: '#FFFFFF',
  success: '#16A34A',
  successText: '#16A34A',
  successSoft: '#F0FDF4',
  successBorder: '#BBF7D0',
  warningSoft: '#FEF3C7',
  warningBorder: '#FDE68A',
  warningText: '#92400E',
  timerCard: '#0F172A',
  timerCardBorder: '#0F172A',
  timerCardLabel: '#94A3B8',
  timerCardText: '#FFFFFF',
  timerCardAccent: '#86EFAC',
  videoTile: '#0F172A',
  videoTileBorder: '#1E293B',
  videoTileSpeaking: '#22C55E',
  videoTileOverlay: 'rgba(15, 23, 42, 0.82)',
  videoTileAvatarBg: '#1E293B',
  videoTilePaused: '#CBD5E1',
  videoTileMic: '#93C5FD',
  videoTileVoteBg: 'rgba(220, 38, 38, 0.92)',
  switchTrackOff: '#CBD5E1',
  switchThumb: '#FFFFFF',
  chatSelfSubtext: '#DBEAFE',
};

export const darkColors: ThemeColors = {
  background: '#090D16',
  surface: '#111827',
  surfaceMuted: '#1E293B',
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  primarySoft: '#172554',
  primaryBorder: '#1E40AF',
  primaryText: '#60A5FA',
  onPrimary: '#FFFFFF',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#8496B0',
  border: '#263244',
  borderFocused: '#60A5FA',
  danger: '#DC2626',
  dangerText: '#F87171',
  dangerSoft: '#3B1117',
  dangerBorder: '#7F1D1D',
  dangerBorderStrong: '#991B1B',
  onDanger: '#FFFFFF',
  success: '#16A34A',
  successText: '#4ADE80',
  successSoft: '#0D2E1E',
  successBorder: '#166534',
  warningSoft: '#3B2806',
  warningBorder: '#78350F',
  warningText: '#FCD34D',
  timerCard: '#111827',
  timerCardBorder: '#263244',
  timerCardLabel: '#94A3B8',
  timerCardText: '#FFFFFF',
  timerCardAccent: '#86EFAC',
  videoTile: '#0F172A',
  videoTileBorder: '#334155',
  videoTileSpeaking: '#22C55E',
  videoTileOverlay: 'rgba(15, 23, 42, 0.86)',
  videoTileAvatarBg: '#1E293B',
  videoTilePaused: '#CBD5E1',
  videoTileMic: '#93C5FD',
  videoTileVoteBg: 'rgba(220, 38, 38, 0.92)',
  switchTrackOff: '#334155',
  switchThumb: '#FFFFFF',
  chatSelfSubtext: '#DBEAFE',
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

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

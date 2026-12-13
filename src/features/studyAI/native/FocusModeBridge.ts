import { NativeModules, Platform } from 'react-native';

export interface FocusPermissionStatus {
  usageStatsGranted: boolean;
  overlayGranted: boolean;
  familyControlsAuthorized: boolean;
}

export interface EssentialAppOption {
  id: 'phone' | 'messages' | 'calculator' | 'emergency' | 'clock';
  label: string;
  description: string;
  locked?: boolean;
  androidPackages: string[];
  iosBundleIds: string[];
}

export const ESSENTIAL_APPS: readonly EssentialAppOption[] = [
  {
    id: 'emergency',
    label: 'Emergency SOS',
    description: 'Always allowed for safety and emergency calls.',
    locked: true,
    androidPackages: [
      'com.android.emergency',
      'com.samsung.android.emergency',
    ],
    iosBundleIds: ['com.apple.mobilephone'],
  },
  {
    id: 'phone',
    label: 'Phone',
    description: 'Incoming and outgoing voice calls.',
    androidPackages: [
      'com.android.dialer',
      'com.google.android.dialer',
      'com.samsung.android.dialer',
      'com.samsung.android.incallui',
      'com.android.incallui',
      'com.oneplus.dialer',
    ],
    iosBundleIds: ['com.apple.mobilephone'],
  },
  {
    id: 'messages',
    label: 'Messages',
    description: 'Essential SMS and urgent texts.',
    androidPackages: [
      'com.android.mms',
      'com.google.android.apps.messaging',
      'com.samsung.android.messaging',
    ],
    iosBundleIds: ['com.apple.MobileSMS'],
  },
  {
    id: 'calculator',
    label: 'Calculator',
    description: 'Quick math and formula calculations.',
    androidPackages: [
      'com.android.calculator2',
      'com.google.android.calculator',
      'com.sec.android.app.popupcalculator',
      'com.miui.calculator',
      'com.coloros.calculator',
      'com.oneplus.calculator',
    ],
    iosBundleIds: ['com.apple.calculator'],
  },
  {
    id: 'clock',
    label: 'Clock & Alarms',
    description: 'System timers and alarms.',
    androidPackages: [
      'com.android.deskclock',
      'com.google.android.deskclock',
      'com.sec.android.app.clockpackage',
      'com.oneplus.deskclock',
    ],
    iosBundleIds: ['com.apple.mobiletimer'],
  },
] as const;

interface NativeFocusModeSpec {
  getPermissionStatus(): Promise<FocusPermissionStatus>;
  requestUsageStatsPermission?: () => Promise<void>;
  requestOverlayPermission?: () => Promise<void>;
  requestFamilyControlsAuthorization?: () => Promise<boolean>;
  startFocusSession(
    whitelistedIdentifiers: string[],
    endsAtEpochMs: number,
  ): Promise<void>;
  stopFocusSession(): Promise<void>;
}

const nativeModule = NativeModules.StudySyncFocusMode as
  | NativeFocusModeSpec
  | undefined;

export const isNativeFocusBridgeAvailable = Boolean(nativeModule);

function resolvePlatformIdentifiers(whitelistedIds: string[]): string[] {
  const allowedSet = new Set([...whitelistedIds, 'emergency']);
  const identifiers = new Set<string>();

  for (const app of ESSENTIAL_APPS) {
    if (!allowedSet.has(app.id)) {
      continue;
    }
    const list = Platform.OS === 'ios' ? app.iosBundleIds : app.androidPackages;
    for (const entry of list) {
      identifiers.add(entry);
    }
  }

  return Array.from(identifiers);
}

export const FocusModeBridge = {
  async getPermissionStatus(): Promise<FocusPermissionStatus> {
    if (!nativeModule) {
      return {
        usageStatsGranted: false,
        overlayGranted: false,
        familyControlsAuthorized: false,
      };
    }
    return nativeModule.getPermissionStatus();
  },

  async requestUsageStatsPermission(): Promise<void> {
    if (Platform.OS !== 'android' || !nativeModule?.requestUsageStatsPermission) {
      return;
    }
    await nativeModule.requestUsageStatsPermission();
  },

  async requestOverlayPermission(): Promise<void> {
    if (Platform.OS !== 'android' || !nativeModule?.requestOverlayPermission) {
      return;
    }
    await nativeModule.requestOverlayPermission();
  },

  async requestFamilyControlsAuthorization(): Promise<boolean> {
    if (
      Platform.OS !== 'ios' ||
      !nativeModule?.requestFamilyControlsAuthorization
    ) {
      return false;
    }
    return nativeModule.requestFamilyControlsAuthorization();
  },

  async startFocusSession(
    whitelistedAppIds: string[],
    endsAtIso: string,
  ): Promise<boolean> {
    if (!nativeModule) {
      return false;
    }
    const endsAtEpochMs = new Date(endsAtIso).getTime();
    if (!Number.isFinite(endsAtEpochMs) || endsAtEpochMs <= Date.now()) {
      return false;
    }
    const identifiers = resolvePlatformIdentifiers(whitelistedAppIds);
    await nativeModule.startFocusSession(identifiers, endsAtEpochMs);
    return true;
  },

  async stopFocusSession(): Promise<void> {
    if (!nativeModule) {
      return;
    }
    await nativeModule.stopFocusSession();
  },
};

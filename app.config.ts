import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'StudySync',
  slug: 'studysync',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'studysync',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.studysync.app',
    infoPlist: {
      NSCameraUsageDescription:
        'StudySync uses your camera during live group study rooms.',
      NSMicrophoneUsageDescription:
        'StudySync uses your microphone for voice discussions in group study rooms.',
      LSApplicationQueriesSchemes: ['tel'],
    },
  },
  android: {
    package: 'com.studysync.app',
    edgeToEdgeEnabled: true,
    permissions: [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.POST_NOTIFICATIONS',
    ],
  },
  plugins: [
    'expo-secure-store',
    'expo-web-browser',
    ['@livekit/react-native-expo-plugin', { android: { audioType: 'communication' } }],
    './plugins/withFocusMode',
  ],
  experiments: {
    tsconfigPaths: true,
  },
  extra: {
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? '',
    },
  },
});

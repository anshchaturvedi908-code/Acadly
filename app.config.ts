import type { ConfigContext, ExpoConfig } from 'expo/config';

const easProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim();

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
        'StudySync uses your microphone for group study and Voice Tutor.',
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
    [
      'expo-image-picker',
      {
        photosPermission:
          'StudySync needs access to your photos so you can set a profile picture.',
        cameraPermission:
          'StudySync needs camera access so you can take a profile picture.',
      },
    ],
    [
      'expo-speech-recognition',
      {
        microphonePermission:
          'StudySync uses your microphone for group study and Voice Tutor.',
        speechRecognitionPermission:
          'StudySync uses speech recognition to detect your tutor wake-word and transcribe questions.',
      },
    ],
    ['@livekit/react-native-expo-plugin', { android: { audioType: 'communication' } }],
    './plugins/withFocusMode',
  ],
  experiments: {
    tsconfigPaths: true,
  },
  ...(easProjectId
    ? {
        extra: {
          eas: {
            projectId: easProjectId,
          },
        },
      }
    : {}),
});

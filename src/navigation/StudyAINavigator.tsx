import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { StudyAIScreen } from '@features/studyAI/screens/StudyAIScreen';
import { FeatureErrorBoundary, withLazyScreen } from '@shared/ui';

import type { StudyAIStackParamList } from './types';

const LazyFocusPermissionsScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/studyAI/screens/FocusPermissionsScreen').then((mod) => ({
      default: mod.FocusPermissionsScreen,
    })),
  ),
);

const LazyFocusWhitelistScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/studyAI/screens/FocusWhitelistScreen').then((mod) => ({
      default: mod.FocusWhitelistScreen,
    })),
  ),
);

const LazyStudySessionTimerScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/studyAI/screens/StudySessionTimerScreen').then((mod) => ({
      default: mod.StudySessionTimerScreen,
    })),
  ),
);

const LazyStudyQuizScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/studyAI/screens/StudyQuizScreen').then((mod) => ({
      default: mod.StudyQuizScreen,
    })),
  ),
);

const Stack = createNativeStackNavigator<StudyAIStackParamList>();

export function StudyAINavigator() {
  return (
    <FeatureErrorBoundary featureName="Study with AI">
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="StudyAISetup" component={StudyAIScreen} />
        <Stack.Screen
          name="FocusPermissions"
          component={LazyFocusPermissionsScreen}
        />
        <Stack.Screen
          name="FocusWhitelist"
          component={LazyFocusWhitelistScreen}
        />
        <Stack.Screen
          name="StudySessionTimer"
          component={LazyStudySessionTimerScreen}
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen name="StudyQuiz" component={LazyStudyQuizScreen} />
      </Stack.Navigator>
    </FeatureErrorBoundary>
  );
}

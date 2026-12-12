import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { WellbeingScreen } from '@features/wellbeing/screens/WellbeingScreen';
import { FeatureErrorBoundary, withLazyScreen } from '@shared/ui';

import type { WellbeingStackParamList } from './types';

const LazyWellbeingReportScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/wellbeing/screens/WellbeingReportScreen').then(
      (mod) => ({ default: mod.WellbeingReportScreen }),
    ),
  ),
);

const LazyCounselorDirectoryScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/wellbeing/screens/CounselorDirectoryScreen').then(
      (mod) => ({ default: mod.CounselorDirectoryScreen }),
    ),
  ),
);

const Stack = createNativeStackNavigator<WellbeingStackParamList>();

export function WellbeingNavigator() {
  return (
    <FeatureErrorBoundary featureName="Student Wellbeing">
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="WellbeingHome" component={WellbeingScreen} />
        <Stack.Screen
          name="WellbeingReport"
          component={LazyWellbeingReportScreen}
        />
        <Stack.Screen
          name="CounselorDirectory"
          component={LazyCounselorDirectoryScreen}
        />
      </Stack.Navigator>
    </FeatureErrorBoundary>
  );
}

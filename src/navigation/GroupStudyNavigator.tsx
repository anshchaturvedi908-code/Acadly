import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { GroupStudyScreen } from '@features/groupStudy/screens/GroupStudyScreen';
import { FeatureErrorBoundary, withLazyScreen } from '@shared/ui';

import type { GroupStudyStackParamList } from './types';

const LazyGroupStudyRoomScreen = withLazyScreen(
  React.lazy(() =>
    import('@features/groupStudy/screens/GroupStudyRoomScreen').then((mod) => ({
      default: mod.GroupStudyRoomScreen,
    })),
  ),
);

const Stack = createNativeStackNavigator<GroupStudyStackParamList>();

export function GroupStudyNavigator() {
  return (
    <FeatureErrorBoundary featureName="Group Study">
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="GroupStudyLobby" component={GroupStudyScreen} />
        <Stack.Screen
          name="GroupStudyRoom"
          component={LazyGroupStudyRoomScreen}
          options={{ gestureEnabled: false }}
        />
      </Stack.Navigator>
    </FeatureErrorBoundary>
  );
}

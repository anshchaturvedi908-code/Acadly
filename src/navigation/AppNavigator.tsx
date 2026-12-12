import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

import { ProfileSetupScreen } from '@features/auth';
import { colors } from '@shared/ui';

import { GroupStudyNavigator } from './GroupStudyNavigator';
import { StudyAINavigator } from './StudyAINavigator';
import { WellbeingNavigator } from './WellbeingNavigator';
import type { AppTabParamList } from './types';

const Tab = createBottomTabNavigator<AppTabParamList>();

function ProfileSettingsRoute() {
  return <ProfileSetupScreen mode="settings" />;
}

export function AppNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
        },
      }}
    >
      <Tab.Screen
        name="GroupStudy"
        component={GroupStudyNavigator}
        options={{ title: 'Group Study' }}
      />
      <Tab.Screen
        name="StudyAI"
        component={StudyAINavigator}
        options={{ title: 'Study AI' }}
      />
      <Tab.Screen
        name="Wellbeing"
        component={WellbeingNavigator}
        options={{ title: 'Wellbeing' }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileSettingsRoute}
        options={{ title: 'Profile' }}
      />
    </Tab.Navigator>
  );
}

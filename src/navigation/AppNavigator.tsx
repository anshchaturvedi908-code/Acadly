import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileSetupScreen } from '@features/auth';
import { radii, useTheme } from '@shared/ui';

import { GroupStudyNavigator } from './GroupStudyNavigator';
import { StudyAINavigator } from './StudyAINavigator';
import { WellbeingNavigator } from './WellbeingNavigator';
import type { AppTabParamList } from './types';

const Tab = createBottomTabNavigator<AppTabParamList>();

function ProfileSettingsRoute() {
  return <ProfileSetupScreen mode="settings" />;
}

function TabBadgeIcon({
  glyph,
  focused,
  color,
  focusedBg,
}: {
  glyph: string;
  focused: boolean;
  color: string;
  focusedBg: string;
}) {
  return (
    <View
      style={[
        styles.iconBadge,
        focused && { backgroundColor: focusedBg, borderColor: color },
      ]}
    >
      <Text style={[styles.iconGlyph, { color }]}>{glyph}</Text>
    </View>
  );
}

export function AppNavigator() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const bottomInset = Math.max(insets.bottom, 6);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
          height: 56 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tab.Screen
        name="GroupStudy"
        component={GroupStudyNavigator}
        options={{
          title: 'Group Study',
          tabBarIcon: ({ focused, color }) => (
            <TabBadgeIcon
              glyph="G"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
            />
          ),
        }}
      />
      <Tab.Screen
        name="StudyAI"
        component={StudyAINavigator}
        options={{
          title: 'Study AI',
          tabBarIcon: ({ focused, color }) => (
            <TabBadgeIcon
              glyph="AI"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Wellbeing"
        component={WellbeingNavigator}
        options={{
          title: 'Wellbeing',
          tabBarIcon: ({ focused, color }) => (
            <TabBadgeIcon
              glyph="W"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileSettingsRoute}
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused, color }) => (
            <TabBadgeIcon
              glyph="P"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  iconBadge: {
    width: 26,
    height: 22,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: {
    fontSize: 11,
    fontWeight: '800',
  },
});

import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileSetupScreen } from '@features/auth';
import { FeatureErrorBoundary, radii, spacing, useTheme } from '@shared/ui';

import { GroupStudyNavigator } from './GroupStudyNavigator';
import { StudyAINavigator } from './StudyAINavigator';
import type { AppTabParamList } from './types';
import { WellbeingNavigator } from './WellbeingNavigator';

const Tab = createBottomTabNavigator<AppTabParamList>();

const FULLSCREEN_CHILD_ROUTES = new Set<string>([
  'GroupStudyRoom',
  'StudySessionTimer',
  'StudyQuiz',
]);

type TabIconKind = 'group' | 'ai' | 'wellbeing' | 'profile';

function ProfileSettingsRoute() {
  return (
    <FeatureErrorBoundary featureName="Profile & Privacy">
      <ProfileSetupScreen mode="settings" />
    </FeatureErrorBoundary>
  );
}

/**
 * Pure React Native study-tracker dock icons wrapped in an active capsule pill.
 */
function TabPillIcon({
  kind,
  focused,
  color,
  focusedBg,
  focusedBorder,
}: {
  kind: TabIconKind;
  focused: boolean;
  color: string;
  focusedBg: string;
  focusedBorder: string;
}) {
  return (
    <View
      style={[
        styles.pill,
        focused && { backgroundColor: focusedBg, borderColor: focusedBorder },
      ]}
    >
      <View style={styles.glyphBox}>
        {kind === 'group' ? (
          <>
            <View style={[styles.deskTileTL, { borderColor: color }]} />
            <View
              style={[
                styles.deskTileTR,
                {
                  borderColor: color,
                  backgroundColor: focused ? color : 'transparent',
                },
              ]}
            />
            <View style={[styles.deskTileBL, { borderColor: color }]} />
            <View style={[styles.deskTileBR, { borderColor: color }]} />
          </>
        ) : null}

        {kind === 'ai' ? (
          <View style={styles.timerWrap}>
            <View style={[styles.timerCrown, { backgroundColor: color }]} />
            <View style={[styles.timerRing, { borderColor: color }]}>
              <View style={[styles.timerHandV, { backgroundColor: color }]} />
              <View style={[styles.timerHandH, { backgroundColor: color }]} />
            </View>
          </View>
        ) : null}

        {kind === 'wellbeing' ? (
          <View style={styles.waveRow}>
            <View style={[styles.waveBar, styles.waveBarSm, { backgroundColor: color }]} />
            <View style={[styles.waveBar, styles.waveBarMd, { backgroundColor: color }]} />
            <View style={[styles.waveBar, styles.waveBarLg, { backgroundColor: color }]} />
            <View style={[styles.waveBar, styles.waveBarMd, { backgroundColor: color }]} />
          </View>
        ) : null}

        {kind === 'profile' ? (
          <View style={styles.profileGlyph}>
            <View style={[styles.profileHead, { borderColor: color }]} />
            <View style={[styles.profileShoulders, { borderColor: color }]} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function AppNavigator() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const bottomInset = Math.max(insets.bottom, spacing.sm);

  const baseTabBarStyle = {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    height: 62 + bottomInset,
    paddingTop: spacing.sm,
    paddingBottom: bottomInset,
    elevation: 0,
    shadowOpacity: 0,
  };

  return (
    <Tab.Navigator
      screenOptions={({ route }) => {
        const focusedChild = getFocusedRouteNameFromRoute(route);
        const hideTabBar = Boolean(
          focusedChild && FULLSCREEN_CHILD_ROUTES.has(focusedChild),
        );

        return {
          headerShown: false,
          tabBarActiveTintColor: colors.primaryText,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: hideTabBar ? { display: 'none' } : baseTabBarStyle,
          tabBarLabelStyle: {
            fontSize: 11,
            lineHeight: 14,
            fontWeight: '600',
            marginTop: 2,
          },
          tabBarItemStyle: {
            paddingHorizontal: 2,
          },
          tabBarAllowFontScaling: true,
        };
      }}
    >
      <Tab.Screen
        name="GroupStudy"
        component={GroupStudyNavigator}
        options={{
          title: 'Groups',
          tabBarIcon: ({ focused, color }) => (
            <TabPillIcon
              kind="group"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
              focusedBorder={colors.primaryBorder}
            />
          ),
        }}
      />
      <Tab.Screen
        name="StudyAI"
        component={StudyAINavigator}
        options={{
          title: 'Focus AI',
          tabBarIcon: ({ focused, color }) => (
            <TabPillIcon
              kind="ai"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
              focusedBorder={colors.primaryBorder}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Wellbeing"
        component={WellbeingNavigator}
        options={{
          title: 'Insights',
          tabBarIcon: ({ focused, color }) => (
            <TabPillIcon
              kind="wellbeing"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
              focusedBorder={colors.primaryBorder}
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
            <TabPillIcon
              kind="profile"
              focused={focused}
              color={color}
              focusedBg={colors.primarySoft}
              focusedBorder={colors.primaryBorder}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  pill: {
    width: 50,
    height: 28,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphBox: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deskTileTL: {
    position: 'absolute',
    top: 1,
    left: 1,
    width: 7,
    height: 7,
    borderRadius: 2,
    borderWidth: 1.6,
  },
  deskTileTR: {
    position: 'absolute',
    top: 1,
    right: 1,
    width: 7,
    height: 7,
    borderRadius: 2,
    borderWidth: 1.6,
  },
  deskTileBL: {
    position: 'absolute',
    bottom: 1,
    left: 1,
    width: 7,
    height: 7,
    borderRadius: 2,
    borderWidth: 1.6,
  },
  deskTileBR: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 7,
    height: 7,
    borderRadius: 2,
    borderWidth: 1.6,
  },
  timerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerCrown: {
    width: 6,
    height: 2,
    borderRadius: 1,
    marginBottom: 1,
  },
  timerRing: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    borderWidth: 1.7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerHandV: {
    position: 'absolute',
    top: 2.5,
    width: 1.6,
    height: 4.5,
    borderRadius: 1,
  },
  timerHandH: {
    position: 'absolute',
    right: 2.5,
    width: 4,
    height: 1.6,
    borderRadius: 1,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2.5,
    height: 15,
  },
  waveBar: {
    width: 2.5,
    borderRadius: 1.5,
  },
  waveBarSm: {
    height: 5,
  },
  waveBarMd: {
    height: 10,
  },
  waveBarLg: {
    height: 15,
  },
  profileGlyph: {
    width: 17,
    height: 17,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 1,
  },
  profileHead: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.7,
  },
  profileShoulders: {
    width: 14,
    height: 6.5,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 1.7,
    borderBottomWidth: 0,
  },
});
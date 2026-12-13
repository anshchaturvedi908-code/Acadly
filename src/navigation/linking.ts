import type { LinkingOptions } from '@react-navigation/native';
import * as Linking from 'expo-linking';

import { getClientEnv } from '@shared/config/env';

import type {
  AppTabParamList,
  AuthStackParamList,
} from './types';

type RootParamList = AuthStackParamList & AppTabParamList;

const env = getClientEnv();

export const navigationLinking: LinkingOptions<RootParamList> = {
  prefixes: [Linking.createURL('/'), `${env.appScheme}://`],
  filter: (url) =>
    !url.includes('auth/callback') && !url.includes('+expo-auth-session'),
  config: {
    screens: {
      SignIn: 'sign-in',
      SignUp: 'sign-up',
      ForgotPassword: 'forgot-password',
      GroupStudy: {
        initialRouteName: 'GroupStudyLobby',
        screens: {
          GroupStudyLobby: 'group-study',
          GroupStudyRoom: 'group-study/room/:roomId',
        },
      },
      StudyAI: {
        initialRouteName: 'StudyAISetup',
        screens: {
          StudyAISetup: 'study-ai',
          FocusPermissions: 'study-ai/permissions',
          FocusWhitelist: 'study-ai/whitelist',
          StudySessionTimer: 'study-ai/session/:sessionId',
          StudyQuiz: 'study-ai/quiz/:sessionId',
        },
      },
      Wellbeing: {
        initialRouteName: 'WellbeingHome',
        screens: {
          WellbeingHome: 'wellbeing',
          WellbeingReport: 'wellbeing/report/:reportId',
          CounselorDirectory: 'wellbeing/counselors',
        },
      },
      Profile: 'profile',
    },
  },
};

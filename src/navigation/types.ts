import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  SignIn: undefined;
  SignUp: undefined;
  ForgotPassword: undefined;
};

export type GroupStudyStackParamList = {
  GroupStudyLobby: undefined;
  GroupStudyRoom: { roomId: string };
};

export type StudyAIStackParamList = {
  StudyAISetup: undefined;
  FocusPermissions: undefined;
  FocusWhitelist: undefined;
  StudySessionTimer: { sessionId: string };
  StudyQuiz: { sessionId: string };
};

export type WellbeingStackParamList = {
  WellbeingHome: undefined;
  WellbeingReport: { reportId: string };
  CounselorDirectory: undefined;
};

export type AppTabParamList = {
  GroupStudy: NavigatorScreenParams<GroupStudyStackParamList>;
  StudyAI: NavigatorScreenParams<StudyAIStackParamList>;
  Wellbeing: NavigatorScreenParams<WellbeingStackParamList>;
  Profile: undefined;
};

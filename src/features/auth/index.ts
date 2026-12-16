export {
  processAuthCallbackUrl,
  requestPasswordReset,
  resendConfirmationEmail,
  signInWithEmail,
  signInWithOAuthProvider,
  signOutUser,
  signUpWithEmail,
  updateUserPassword,
  type AuthCallbackResult,
  type OAuthProvider,
  type SignUpResult,
} from './api/authApi';
export {
  fetchMyProfile,
  fetchPublicProfile,
  fetchPublicProfilesByIds,
  fetchPublicProfilesByNiche,
  removeProfileAvatar,
  uploadProfileAvatar,
  upsertMyProfile,
  type PublicProfilesPage,
} from './api/profileApi';
export { AuthHeader } from './components/AuthHeader';
export {
  type PickedAvatarAsset,
  ProfilePhotoPicker,
} from './components/ProfilePhotoPicker';
export { AuthProvider, useAuth } from './context/AuthContext';
export {
  useMyProfile,
  usePublicProfile,
  usePublicProfilesByIds,
  usePublicProfilesByNiche,
  useRemoveAvatar,
  useUpdateAiTutorName,
  useUpdateProfile,
  useUploadAvatar,
  type UploadAvatarInput,
} from './hooks/useProfile';
export { ForgotPasswordScreen } from './screens/ForgotPasswordScreen';
export { ProfileSetupScreen } from './screens/ProfileSetupScreen';
export { SignInScreen } from './screens/SignInScreen';
export { SignUpScreen } from './screens/SignUpScreen';
export { UpdatePasswordScreen } from './screens/UpdatePasswordScreen';

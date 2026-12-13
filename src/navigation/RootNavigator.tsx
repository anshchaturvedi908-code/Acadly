import React from 'react';

import { AppNavigator } from './AppNavigator';
import { ProtectedRoute } from './ProtectedRoute';

export function RootNavigator() {
  return (
    <ProtectedRoute requireCompleteProfile>
      <AppNavigator />
    </ProtectedRoute>
  );
}

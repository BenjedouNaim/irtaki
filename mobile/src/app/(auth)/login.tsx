import React from 'react';
import { useRouter } from 'expo-router';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { homeRouteForRole } from '@/navigation/roleHome';
import type { Role } from '@/shared/auth';

export default function LoginPage() {
  const router = useRouter();
  return (
    <LoginScreen
      onLoginSuccess={(role) => router.replace(homeRouteForRole(role as Role))}
    />
  );
}

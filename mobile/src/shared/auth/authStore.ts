import { create } from 'zustand';
import { Role, SupervisorScope } from './types';

export interface AuthState {
  accessToken: string | null;
  role: Role | null;
  supervisorScope: SupervisorScope | null;
  userId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setSession: (
    accessToken: string,
    role: Role,
    userId: string,
    scope?: SupervisorScope,
  ) => void;
  clearSession: () => void;
  setLoading: (isLoading: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  role: null,
  supervisorScope: null,
  userId: null,
  isAuthenticated: false,
  isLoading: true,
  setSession: (accessToken, role, userId, scope) =>
    set({
      accessToken,
      role,
      userId,
      supervisorScope: role === 'Supervisor' ? (scope ?? null) : null,
      isAuthenticated: true,
      isLoading: false,
    }),
  clearSession: () =>
    set({
      accessToken: null,
      role: null,
      supervisorScope: null,
      userId: null,
      isAuthenticated: false,
      isLoading: false,
    }),
  setLoading: (isLoading) => set({ isLoading }),
}));

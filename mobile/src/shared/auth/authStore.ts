import { create } from 'zustand';
import { Role } from './types';

export interface AuthState {
  accessToken: string | null;
  role: Role | null;
  userId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setSession: (accessToken: string, role: Role, userId: string) => void;
  clearSession: () => void;
  setLoading: (isLoading: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  role: null,
  userId: null,
  isAuthenticated: false,
  isLoading: true,
  setSession: (accessToken, role, userId) =>
    set({ accessToken, role, userId, isAuthenticated: true, isLoading: false }),
  clearSession: () =>
    set({
      accessToken: null,
      role: null,
      userId: null,
      isAuthenticated: false,
      isLoading: false,
    }),
  setLoading: (isLoading) => set({ isLoading }),
}));

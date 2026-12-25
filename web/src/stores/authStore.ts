import { create } from 'zustand';

interface AuthState {
  token: string | null;
  username: string;
  authReady: boolean;
  setAuth: (token: string, username: string) => void;
  setAuthReady: (ready: boolean) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  username: '',
  authReady: false,
  setAuth: (token, username) => set({ token, username, authReady: true }),
  setAuthReady: (authReady) => set({ authReady }),
  clearAuth: () => set({ token: null, username: '', authReady: true }),
}));

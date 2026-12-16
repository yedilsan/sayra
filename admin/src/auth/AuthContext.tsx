import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getSession, onSessionChange, type Session } from '../api/client';
import { login as apiLogin, logout as apiLogout } from '../api/endpoints';

interface AuthState {
  session: Session | null;
  /** True after the server stopped accepting the session. */
  expired: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(getSession);
  const [expired, setExpired] = useState(false);

  useEffect(
    () =>
      onSessionChange((next, reason) => {
        setSessionState(next);
        setExpired(!next && reason === 'expired');
      }),
    [],
  );

  const value = useMemo<AuthState>(
    () => ({
      session,
      expired,
      login: async (email, password) => {
        await apiLogin(email, password);
        setExpired(false);
      },
      logout: () => apiLogout(),
    }),
    [session, expired],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}

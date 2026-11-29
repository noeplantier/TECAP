import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isBackendEnabled } from '../lib/runtime';
import { getCurrentSession, onAuthChange, type Session } from '../services';
import { useAppStore } from './useAppStore';

export type SessionState = {
  status: 'loading' | 'signedIn' | 'signedOut';
  userId?: string;
  email?: string;
};

const SessionContext = createContext<SessionState>({ status: 'signedOut' });

/**
 * Single source of truth for "is someone signed in".
 * - Backend mode: derived from the Supabase session for the whole app lifetime, so an expired
 *   or revoked session signs the UI out. Cached server data and local prefs are wiped when the
 *   person changes or signs out.
 * - Demo mode: derived from the local demo flag.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const demoSignedIn = useAppStore((state) => state.isAuthenticated);
  const [backendState, setBackendState] = useState<SessionState>({ status: 'loading' });
  const lastUserId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!isBackendEnabled) return;
    let active = true;
    const apply = (session: Session | null) => {
      if (!active) return;
      const nextUserId = session?.user.id;
      if (lastUserId.current !== nextUserId) {
        // Leaving an account (sign-out or switching user) drops cached server data and local prefs.
        if (lastUserId.current !== undefined) {
          queryClient.clear();
          useAppStore.getState().resetDemo();
        }
        lastUserId.current = nextUserId;
      }
      setBackendState((previous) => {
        if (!session) return previous.status === 'signedOut' ? previous : { status: 'signedOut' };
        if (previous.status === 'signedIn' && previous.userId === session.user.id) return previous;
        return { status: 'signedIn', userId: session.user.id, email: session.user.email };
      });
    };
    void getCurrentSession()
      .then(apply)
      .catch(() => apply(null));
    const unsubscribe = onAuthChange(apply);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<SessionState>(
    () =>
      isBackendEnabled
        ? backendState
        : {
            status: demoSignedIn ? 'signedIn' : 'signedOut',
            userId: demoSignedIn ? 'demo' : undefined,
          },
    [backendState, demoSignedIn],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

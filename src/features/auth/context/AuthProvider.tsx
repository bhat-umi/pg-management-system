import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { PG_OWNER_ROLE } from '@shared/constants/auth';
import type {
  InitialPasswordChangeInput,
  LoginInput,
  PasswordResetRequestInput,
} from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';

import { normalizeError } from '@/lib/errors/normalizeError';

import type { Unsubscribe } from '../repositories/authRepository.interface';
import type { AuthSession } from '../services/authService';
import { authService } from '../services/authService.instance';
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context';

const SELECTED_PG_PREFIX = 'pgm:selectedPg:';

function clearSelectedPgStorage(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(SELECTED_PG_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage is optional. Nothing else to clear.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [initError, setInitError] = useState<AuthContextValue['initError']>(null);

  useEffect(() => {
    let disposed = false;
    let requestId = 0;
    let unsubscribeAuth: Unsubscribe = () => undefined;
    let unsubscribeProfile: Unsubscribe = () => undefined;

    const applyProfile = (nextProfile: UserProfile | null) => {
      if (disposed) {
        return;
      }

      if (!nextProfile || nextProfile.status !== 'active') {
        unsubscribeProfile();
        unsubscribeProfile = () => undefined;
        setProfile(null);
        setBootstrapping(false);
        void authService.signOut();
        return;
      }

      setInitError(null);
      setProfile(nextProfile);
      setBootstrapping(false);
    };

    const watchProfile = (uid: string) => {
      unsubscribeProfile();
      unsubscribeProfile = authService.subscribeToProfile(uid, applyProfile, (error) => {
        if (!disposed) {
          setInitError(normalizeError(error));
        }
      });
    };

    const stopWatchingProfile = () => {
      unsubscribeProfile();
      unsubscribeProfile = () => undefined;
    };

    try {
      unsubscribeAuth = authService.subscribeToAuthState(
        (authUser) => {
          const currentRequest = ++requestId;
          stopWatchingProfile();

          if (!authUser) {
            if (!disposed) {
              setProfile(null);
              setBootstrapping(false);
            }
            return;
          }

          void authService
            .restoreSession(authUser)
            .then((session) => {
              if (disposed || currentRequest !== requestId) {
                return;
              }

              if (!session) {
                setProfile(null);
                setBootstrapping(false);
                return;
              }

              setInitError(null);
              setProfile(session.profile);
              setBootstrapping(false);
              watchProfile(session.uid);
            })
            .catch((error: unknown) => {
              if (disposed || currentRequest !== requestId) {
                return;
              }
              setInitError(normalizeError(error));
              setProfile(null);
              setBootstrapping(false);
            });
        },
        (error) => {
          if (!disposed) {
            setInitError(normalizeError(error));
            setBootstrapping(false);
          }
        },
      );
    } catch (error) {
      setInitError(normalizeError(error));
      setBootstrapping(false);
    }

    return () => {
      disposed = true;
      unsubscribeAuth();
      unsubscribeProfile();
    };
  }, []);

  useEffect(() => {
    if (!bootstrapping && profile === null) {
      queryClient.clear();
      clearSelectedPgStorage();
    }
  }, [bootstrapping, profile, queryClient]);

  const signIn = useCallback(async (input: LoginInput): Promise<AuthSession> => {
    const session = await authService.signIn(input);
    setInitError(null);
    setProfile(session.profile);
    setBootstrapping(false);
    return session;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await authService.signOut();
    } finally {
      setProfile(null);
      setBootstrapping(false);
    }
  }, []);

  const changeInitialPassword = useCallback(
    async (input: InitialPasswordChangeInput): Promise<UserProfile> => {
      const updatedProfile = await authService.changeInitialPassword(input);
      setProfile(updatedProfile);
      return updatedProfile;
    },
    [],
  );

  const sendPasswordResetEmail = useCallback(
    async (input: PasswordResetRequestInput): Promise<void> => {
      await authService.sendPasswordResetEmail(input);
    },
    [],
  );

  const status: AuthStatus = bootstrapping
    ? 'bootstrapping'
    : !profile || profile.status !== 'active'
      ? 'signed_out'
      : profile.role === PG_OWNER_ROLE && profile.mustChangePassword
        ? 'needs_password_change'
        : 'authenticated';

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      profile: status === 'signed_out' ? null : profile,
      initError,
      signIn,
      signOut,
      changeInitialPassword,
      sendPasswordResetEmail,
    }),
    [status, profile, initError, signIn, signOut, changeInitialPassword, sendPasswordResetEmail],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

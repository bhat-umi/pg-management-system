import { ERROR_CODES } from '@shared/constants/errors';
import type { InitialPasswordChangeInput } from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';

import { AppError } from '@/lib/errors/app-error';
import { DEMO_LOGINS, getDemoSessionUid, setDemoSession, type DemoRole } from '@/lib/demo/mode';
import { getDemoDb, updateDemoDb } from '@/lib/demo/store';
import { clone } from '@/lib/demo/utils';

import type { AuthRepository, AuthUser, Unsubscribe } from './authRepository.interface';

let currentUid: string | null = typeof window !== 'undefined' ? getDemoSessionUid() : null;
const listeners = new Set<(user: AuthUser | null) => void>();

function authUserFor(uid: string | null): AuthUser | null {
  if (!uid) return null;
  const user = getDemoDb().users.find((item) => item.uid === uid);
  return user ? { uid: user.uid, email: user.email } : null;
}

function notify(): void {
  const user = authUserFor(currentUid);
  for (const listener of listeners) {
    listener(user);
  }
}

export const demoAuthRepository: AuthRepository = {
  getCurrentAuthUser() {
    return authUserFor(currentUid);
  },

  onAuthStateChanged(listener): Unsubscribe {
    listeners.add(listener);
    listener(authUserFor(currentUid));
    return () => {
      listeners.delete(listener);
    };
  },

  async signInWithEmail(email, password) {
    const role = (Object.keys(DEMO_LOGINS) as DemoRole[]).find((key) => {
      const account = DEMO_LOGINS[key];
      return account.email.toLowerCase() === email.toLowerCase();
    });
    if (!role || DEMO_LOGINS[role].password !== password) {
      throw new AppError(ERROR_CODES.INVALID_CREDENTIALS, 'The email or password is incorrect.');
    }
    currentUid = DEMO_LOGINS[role].uid;
    setDemoSession(currentUid);
    notify();
  },

  async signOut() {
    currentUid = null;
    setDemoSession(null);
    notify();
  },

  async getUserProfile(uid) {
    const user = getDemoDb().users.find((item) => item.uid === uid);
    return user ? clone(user) : null;
  },

  onUserProfileChanged(uid, listener): Unsubscribe {
    const user = getDemoDb().users.find((item) => item.uid === uid);
    listener(user ? clone(user) : null);
    return () => undefined;
  },

  async refreshIdToken() {
    // Demo mode has no tokens.
  },

  async completeInitialPasswordChange(_input: InitialPasswordChangeInput) {
    if (!currentUid) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.');
    }
    updateDemoDb((db) => {
      const user = db.users.find((item) => item.uid === currentUid);
      if (user) {
        user.mustChangePassword = false;
      }
    });
  },

  async sendPasswordResetEmail() {
    // Demo mode has no email service.
  },
};

export function currentDemoProfile(): UserProfile | null {
  const uid = currentUid ?? getDemoSessionUid();
  const user = getDemoDb().users.find((item) => item.uid === uid);
  return user ? clone(user) : null;
}

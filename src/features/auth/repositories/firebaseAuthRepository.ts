import {
  onAuthStateChanged as firebaseOnAuthStateChanged,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, Timestamp, type DocumentSnapshot } from 'firebase/firestore';

import { ERROR_CODES } from '@shared/constants/errors';
import type { InitialPasswordChangeInput } from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';
import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';
import { getFirebaseAuth } from '@/lib/firebase/auth';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type { AuthRepository, AuthUser, Unsubscribe } from './authRepository.interface';

function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function toAuthUser(user: { uid: string; email: string | null } | null): AuthUser | null {
  return user ? { uid: user.uid, email: user.email } : null;
}

function mapUserProfile(uid: string, data: Record<string, unknown>): UserProfile {
  const role = data.role;
  const status = data.status;

  if (
    typeof data.email !== 'string' ||
    typeof data.displayName !== 'string' ||
    (role !== 'super_admin' && role !== 'pg_owner') ||
    (status !== 'active' && status !== 'disabled')
  ) {
    throw new AppError(ERROR_CODES.PROFILE_NOT_FOUND, 'Your account profile is not valid.');
  }

  return {
    uid,
    email: data.email,
    displayName: data.displayName,
    phone: typeof data.phone === 'string' ? data.phone : null,
    role,
    status,
    mustChangePassword: data.mustChangePassword === true,
    pgIds: Array.isArray(data.pgIds)
      ? data.pgIds.filter((value): value is string => typeof value === 'string')
      : [],
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapProfileSnapshot(snapshot: DocumentSnapshot): UserProfile | null {
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data() as Record<string, unknown> | undefined;
  return data ? mapUserProfile(snapshot.id, data) : null;
}

export const firebaseAuthRepository: AuthRepository = {
  getCurrentAuthUser() {
    return toAuthUser(getFirebaseAuth().currentUser);
  },

  onAuthStateChanged(listener, onError): Unsubscribe {
    try {
      return firebaseOnAuthStateChanged(
        getFirebaseAuth(),
        (user) => listener(toAuthUser(user)),
        (error) => onError(normalizeError(error)),
      );
    } catch (error) {
      onError(normalizeError(error));
      return () => undefined;
    }
  },

  async signInWithEmail(email, password) {
    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async signOut() {
    try {
      await firebaseSignOut(getFirebaseAuth());
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async getUserProfile(uid) {
    try {
      const snapshot = await getDoc(doc(getFirebaseDb(), 'users', uid));
      return mapProfileSnapshot(snapshot);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  onUserProfileChanged(uid, listener, onError): Unsubscribe {
    try {
      return onSnapshot(
        doc(getFirebaseDb(), 'users', uid),
        (snapshot) => {
          try {
            listener(mapProfileSnapshot(snapshot));
          } catch (error) {
            onError(normalizeError(error));
          }
        },
        (error) => onError(normalizeError(error)),
      );
    } catch (error) {
      onError(normalizeError(error));
      return () => undefined;
    }
  },

  async refreshIdToken() {
    const user = getFirebaseAuth().currentUser;
    if (!user) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.');
    }
    try {
      await user.getIdToken(true);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async completeInitialPasswordChange(input) {
    try {
      await callFunction<InitialPasswordChangeInput, { success: boolean }>(
        'completeInitialPasswordChange',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async sendPasswordResetEmail(email) {
    try {
      await firebaseSendPasswordResetEmail(getFirebaseAuth(), email);
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

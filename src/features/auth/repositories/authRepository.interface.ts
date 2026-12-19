import type { InitialPasswordChangeInput } from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';

export interface AuthUser {
  uid: string;
  email: string | null;
}

export type Unsubscribe = () => void;

/**
 * Auth data boundary. Firebase Auth types never leave this interface.
 */
export interface AuthRepository {
  getCurrentAuthUser(): AuthUser | null;
  onAuthStateChanged(
    listener: (user: AuthUser | null) => void,
    onError: (error: unknown) => void,
  ): Unsubscribe;
  signInWithEmail(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  getUserProfile(uid: string): Promise<UserProfile | null>;
  onUserProfileChanged(
    uid: string,
    listener: (profile: UserProfile | null) => void,
    onError: (error: unknown) => void,
  ): Unsubscribe;
  refreshIdToken(): Promise<void>;
  completeInitialPasswordChange(input: InitialPasswordChangeInput): Promise<void>;
  sendPasswordResetEmail(email: string): Promise<void>;
}

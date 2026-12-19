import { ERROR_CODES } from '@shared/constants/errors';
import { PG_OWNER_ROLE } from '@shared/constants/auth';
import {
  initialPasswordChangeInputSchema,
  loginSchema,
  passwordResetRequestSchema,
  type InitialPasswordChangeInput,
  type LoginInput,
  type PasswordResetRequestInput,
} from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type {
  AuthRepository,
  AuthUser,
  Unsubscribe,
} from '../repositories/authRepository.interface';

export interface AuthSession {
  uid: string;
  email: string;
  profile: UserProfile;
}

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

export class AuthService {
  constructor(private readonly repository: AuthRepository) {}

  subscribeToAuthState(
    listener: (user: AuthUser | null) => void,
    onError: (error: unknown) => void,
  ): Unsubscribe {
    return this.repository.onAuthStateChanged(listener, onError);
  }

  subscribeToProfile(
    uid: string,
    listener: (profile: UserProfile | null) => void,
    onError: (error: unknown) => void,
  ): Unsubscribe {
    return this.repository.onUserProfileChanged(uid, listener, onError);
  }

  getCurrentAuthUser(): AuthUser | null {
    return this.repository.getCurrentAuthUser();
  }

  async restoreSession(authUser: AuthUser): Promise<AuthSession | null> {
    const profile = await this.repository.getUserProfile(authUser.uid);

    if (!profile || profile.status !== 'active') {
      await this.safeSignOut();
      return null;
    }

    return {
      uid: authUser.uid,
      email: authUser.email ?? profile.email,
      profile,
    };
  }

  async signIn(input: LoginInput): Promise<AuthSession> {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    const email = parsed.data.email.trim().toLowerCase();

    try {
      await this.repository.signInWithEmail(email, parsed.data.password);
    } catch (error) {
      throw normalizeError(error);
    }

    let profile: UserProfile | null;
    try {
      const authUser = this.repository.getCurrentAuthUser() ?? {
        uid: '',
        email,
      };
      if (!authUser.uid) {
        await this.safeSignOut();
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'Sign in failed. Try again.');
      }
      profile = await this.repository.getUserProfile(authUser.uid);
    } catch (error) {
      await this.safeSignOut();
      throw normalizeError(error);
    }

    if (!profile) {
      await this.safeSignOut();
      throw new AppError(
        ERROR_CODES.PROFILE_NOT_FOUND,
        'Your account profile is missing. Contact the administrator.',
      );
    }

    if (profile.status !== 'active') {
      await this.safeSignOut();
      throw new AppError(
        ERROR_CODES.ACCOUNT_DISABLED,
        'This account is disabled. Contact the administrator.',
      );
    }

    const authUser = this.repository.getCurrentAuthUser();

    return {
      uid: authUser?.uid ?? profile.uid,
      email: authUser?.email ?? profile.email,
      profile,
    };
  }

  async changeInitialPassword(input: InitialPasswordChangeInput): Promise<UserProfile> {
    const parsed = initialPasswordChangeInputSchema.safeParse(input);
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    const authUser = this.repository.getCurrentAuthUser();
    if (!authUser) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.');
    }

    const profile = await this.repository.getUserProfile(authUser.uid);
    if (!profile) {
      throw new AppError(ERROR_CODES.PROFILE_NOT_FOUND, 'Your account profile is missing.');
    }
    if (profile.role !== PG_OWNER_ROLE || profile.status !== 'active') {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'You cannot change the password for this account.');
    }
    if (!profile.mustChangePassword) {
      throw new AppError(
        ERROR_CODES.PASSWORD_CHANGE_NOT_REQUIRED,
        'You do not need to change your password.',
      );
    }

    try {
      await this.repository.completeInitialPasswordChange(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }

    try {
      await this.repository.refreshIdToken();
    } catch {
      // The password change already succeeded. A token refresh is not required
      // for rules because the password gate lives in the user document.
    }

    const updatedProfile = await this.repository.getUserProfile(authUser.uid);
    if (!updatedProfile) {
      throw new AppError(ERROR_CODES.PROFILE_NOT_FOUND, 'Your account profile is missing.');
    }

    return updatedProfile;
  }

  async signOut(): Promise<void> {
    await this.safeSignOut();
  }

  async sendPasswordResetEmail(input: PasswordResetRequestInput): Promise<void> {
    const parsed = passwordResetRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      await this.repository.sendPasswordResetEmail(parsed.data.email.trim().toLowerCase());
    } catch (error) {
      const normalized = normalizeError(error);
      // Do not reveal whether an account exists for this email address.
      if (normalized.code === ERROR_CODES.INVALID_CREDENTIALS) {
        return;
      }
      throw normalized;
    }
  }

  private async safeSignOut(): Promise<void> {
    try {
      await this.repository.signOut();
    } catch {
      // Signing out locally is still the safe result when the SDK call fails.
    }
  }
}

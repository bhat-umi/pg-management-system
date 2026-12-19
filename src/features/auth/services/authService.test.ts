import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import type { InitialPasswordChangeInput, PasswordResetRequestInput } from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';

import { makeProfile } from '@/test/fixtures';

import type {
  AuthRepository,
  AuthUser,
  Unsubscribe,
} from '../repositories/authRepository.interface';
import { AuthService } from './authService';

class FakeAuthRepository implements AuthRepository {
  currentUser: AuthUser | null = null;
  profile: UserProfile | null = null;

  getCurrentAuthUser = vi.fn((): AuthUser | null => this.currentUser);

  onAuthStateChanged = vi.fn(
    (_listener: (user: AuthUser | null) => void, _onError: (error: unknown) => void): Unsubscribe =>
      () =>
        undefined,
  );

  onUserProfileChanged = vi.fn(
    (
      _uid: string,
      _listener: (profile: UserProfile | null) => void,
      _onError: (error: unknown) => void,
    ): Unsubscribe =>
      () =>
        undefined,
  );

  signInWithEmail = vi.fn(async (email: string, _password: string): Promise<void> => {
    this.currentUser = { uid: this.profile?.uid ?? 'owner-1', email };
  });

  signOut = vi.fn(async (): Promise<void> => {
    this.currentUser = null;
  });

  getUserProfile = vi.fn(async (_uid: string): Promise<UserProfile | null> => this.profile);

  refreshIdToken = vi.fn(async (): Promise<void> => undefined);

  completeInitialPasswordChange = vi.fn(
    async (_input: InitialPasswordChangeInput): Promise<void> => {
      if (this.profile) {
        this.profile = { ...this.profile, mustChangePassword: false };
      }
    },
  );

  sendPasswordResetEmail = vi.fn(async (_email: string): Promise<void> => undefined);
}

describe('AuthService', () => {
  let repository: FakeAuthRepository;
  let service: AuthService;

  beforeEach(() => {
    repository = new FakeAuthRepository();
    service = new AuthService(repository);
  });

  it('signs in, normalizes the email, and returns the active profile', async () => {
    repository.profile = makeProfile({ mustChangePassword: true });

    const session = await service.signIn({
      email: 'Owner@Example.COM',
      password: 'Temp#Pass123',
    });

    expect(repository.signInWithEmail).toHaveBeenCalledWith('owner@example.com', 'Temp#Pass123');
    expect(session.uid).toBe('owner-1');
    expect(session.profile.mustChangePassword).toBe(true);
  });

  it('rejects a disabled owner and signs out', async () => {
    repository.profile = makeProfile({ status: 'disabled' });

    await expect(
      service.signIn({ email: 'owner@example.com', password: 'Temp#Pass123' }),
    ).rejects.toMatchObject({ code: ERROR_CODES.ACCOUNT_DISABLED });

    expect(repository.signOut).toHaveBeenCalled();
  });

  it('rejects invalid sign-in input before calling Firebase', async () => {
    await expect(
      service.signIn({ email: 'not-an-email', password: 'Temp#Pass123' }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { email: expect.any(String) },
    });

    expect(repository.signInWithEmail).not.toHaveBeenCalled();
  });

  it('changes the first-login password and returns the cleared profile', async () => {
    repository.currentUser = { uid: 'owner-1', email: 'owner@example.com' };
    repository.profile = makeProfile({ mustChangePassword: true });

    const updated = await service.changeInitialPassword({
      currentPassword: 'Temp#Pass1',
      newPassword: 'Newpass#123',
    });

    expect(repository.completeInitialPasswordChange).toHaveBeenCalledWith({
      currentPassword: 'Temp#Pass1',
      newPassword: 'Newpass#123',
    });
    expect(updated.mustChangePassword).toBe(false);
    expect(repository.refreshIdToken).toHaveBeenCalled();
  });

  it('does not change a password when the account has already changed it', async () => {
    repository.currentUser = { uid: 'owner-1', email: 'owner@example.com' };
    repository.profile = makeProfile({ mustChangePassword: false });

    await expect(
      service.changeInitialPassword({
        currentPassword: 'Temp#Pass1',
        newPassword: 'Newpass#123',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.PASSWORD_CHANGE_NOT_REQUIRED });

    expect(repository.completeInitialPasswordChange).not.toHaveBeenCalled();
  });

  it('does not reveal whether an email exists when sending a reset link', async () => {
    repository.sendPasswordResetEmail.mockRejectedValueOnce({ code: 'auth/user-not-found' });
    const input: PasswordResetRequestInput = { email: 'missing@example.com' };

    await expect(service.sendPasswordResetEmail(input)).resolves.toBeUndefined();
  });
});

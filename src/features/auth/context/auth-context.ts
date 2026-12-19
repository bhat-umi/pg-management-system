import { createContext } from 'react';

import type {
  InitialPasswordChangeInput,
  LoginInput,
  PasswordResetRequestInput,
} from '@shared/schemas/auth';
import type { UserProfile } from '@shared/types/auth';

import type { AppError } from '@/lib/errors/app-error';

import type { AuthSession } from '../services/authService';

export type AuthStatus = 'bootstrapping' | 'signed_out' | 'needs_password_change' | 'authenticated';

export interface AuthContextValue {
  status: AuthStatus;
  profile: UserProfile | null;
  initError: AppError | null;
  signIn: (input: LoginInput) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  changeInitialPassword: (input: InitialPasswordChangeInput) => Promise<UserProfile>;
  sendPasswordResetEmail: (input: PasswordResetRequestInput) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

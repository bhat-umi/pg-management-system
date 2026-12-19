import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import { PG_OWNER_ROLE } from '@shared/constants/auth';
import {
  CHANGE_PASSWORD_PATH,
  LOGIN_PATH,
  OWNER_HOME_PATH,
  resolveHomePath,
} from '@shared/utils/authRouting';

import { FullPageLoader } from '@/components/common/FullPageLoader';

import { useAuth } from '../hooks/useAuth';

/**
 * Guard for /change-password. Only a PG Owner who still has the temporary
 * password can use that page.
 */
export function RequireInitialPasswordChange({ children }: { children: ReactNode }) {
  const { status, profile } = useAuth();

  if (status === 'bootstrapping') {
    return <FullPageLoader label="Checking your account…" />;
  }

  if (status === 'signed_out' || !profile) {
    return <Navigate to={LOGIN_PATH} replace />;
  }

  if (profile.role !== PG_OWNER_ROLE) {
    return <Navigate to={resolveHomePath(profile.role)} replace />;
  }

  if (!profile.mustChangePassword || status !== 'needs_password_change') {
    return <Navigate to={OWNER_HOME_PATH} replace />;
  }

  return <>{children}</>;
}

/**
 * Gate for owner pages. It prevents a temporary-password owner from opening
 * any business page even when the URL is typed by hand.
 */
export function RequirePasswordChanged({ children }: { children: ReactNode }) {
  const { status, profile } = useAuth();

  if (status === 'bootstrapping') {
    return <FullPageLoader label="Checking your account…" />;
  }

  if (status === 'signed_out' || !profile) {
    return <Navigate to={LOGIN_PATH} replace />;
  }

  if (profile.role === PG_OWNER_ROLE && profile.mustChangePassword) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  }

  return <>{children}</>;
}

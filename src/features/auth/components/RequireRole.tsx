import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import type { UserRole } from '@shared/constants/auth';
import { FORBIDDEN_PATH, LOGIN_PATH } from '@shared/utils/authRouting';

import { FullPageLoader } from '@/components/common/FullPageLoader';

import { useAuth } from '../hooks/useAuth';

interface RequireRoleProps {
  roles: readonly UserRole[];
  children: ReactNode;
  loginPath?: string;
}

/**
 * Self-contained role guard. It can be used directly or through withRoleGuard.
 */
export function RequireRole({ roles, children, loginPath = LOGIN_PATH }: RequireRoleProps) {
  const { status, profile } = useAuth();
  const location = useLocation();

  if (status === 'bootstrapping') {
    return <FullPageLoader label="Checking your access…" />;
  }

  if (status === 'signed_out' || !profile) {
    return (
      <Navigate to={loginPath} replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  }

  if (!roles.includes(profile.role)) {
    return <Navigate to={FORBIDDEN_PATH} replace />;
  }

  return <>{children}</>;
}

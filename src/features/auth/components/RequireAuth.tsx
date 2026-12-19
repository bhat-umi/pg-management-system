import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { LOGIN_PATH } from '@shared/utils/authRouting';

import { FullPageLoader } from '@/components/common/FullPageLoader';

import { useAuth } from '../hooks/useAuth';

interface RequireAuthProps {
  children: ReactNode;
  loginPath?: string;
}

export function RequireAuth({ children, loginPath = LOGIN_PATH }: RequireAuthProps) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'bootstrapping') {
    return <FullPageLoader label="Checking your session…" />;
  }

  if (status === 'signed_out') {
    return (
      <Navigate to={loginPath} replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  }

  return <>{children}</>;
}

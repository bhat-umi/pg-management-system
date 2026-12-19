import { Navigate } from 'react-router-dom';

import { resolveHomePath } from '@shared/utils/authRouting';

import { FullPageLoader } from '@/components/common/FullPageLoader';

import { LoginForm } from '../components/LoginForm';
import { useAuth } from '../hooks/useAuth';

interface LoginPageProps {
  portal: 'owner' | 'admin';
}

export function LoginPage({ portal }: LoginPageProps) {
  const { status, profile } = useAuth();

  if (status === 'bootstrapping') {
    return <FullPageLoader label="Checking your session…" />;
  }

  if (status === 'needs_password_change') {
    return <Navigate to="/change-password" replace />;
  }

  if (status === 'authenticated' && profile) {
    return <Navigate to={resolveHomePath(profile.role)} replace />;
  }

  return <LoginForm portal={portal} />;
}

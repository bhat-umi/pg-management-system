import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { LoginInput } from '@shared/schemas/auth';
import { resolveHomePath } from '@shared/utils/authRouting';

import { normalizeError } from '@/lib/errors/normalizeError';

import { useAuth } from './useAuth';

export function useLogin() {
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: (values: LoginInput) => signIn(values),
    onSuccess: (session) => {
      navigate(resolveHomePath(session.profile.role, session.profile.mustChangePassword), {
        replace: true,
      });
    },
    onError: (error) => {
      normalizeError(error);
    },
  });

  return {
    login: mutation.mutateAsync,
    isPending: mutation.isPending,
    error: mutation.error ? normalizeError(mutation.error) : null,
  };
}

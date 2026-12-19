import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { InitialPasswordChangeInput } from '@shared/schemas/auth';
import { resolveHomePath } from '@shared/utils/authRouting';

import { normalizeError } from '@/lib/errors/normalizeError';

import { useAuth } from './useAuth';

export function useChangeInitialPassword() {
  const { changeInitialPassword } = useAuth();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: (input: InitialPasswordChangeInput) => changeInitialPassword(input),
    onSuccess: (profile) => {
      navigate(resolveHomePath(profile.role, profile.mustChangePassword), { replace: true });
    },
    onError: (error) => {
      normalizeError(error);
    },
  });

  return {
    changePassword: mutation.mutateAsync,
    isPending: mutation.isPending,
    error: mutation.error ? normalizeError(mutation.error) : null,
  };
}

import { useMutation } from '@tanstack/react-query';

import type { PasswordResetRequestInput } from '@shared/schemas/auth';

import { normalizeError } from '@/lib/errors/normalizeError';

import { useAuth } from './useAuth';

export function usePasswordReset() {
  const { sendPasswordResetEmail } = useAuth();

  const mutation = useMutation({
    mutationFn: (input: PasswordResetRequestInput) => sendPasswordResetEmail(input),
    onError: (error) => {
      normalizeError(error);
    },
  });

  return {
    sendReset: mutation.mutateAsync,
    isPending: mutation.isPending,
    error: mutation.error ? normalizeError(mutation.error) : null,
  };
}

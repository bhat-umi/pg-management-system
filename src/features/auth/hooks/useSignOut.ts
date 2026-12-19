import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { LOGIN_PATH } from '@shared/utils/authRouting';

import { useAuth } from './useAuth';

export function useSignOut(redirectTo: string = LOGIN_PATH) {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      navigate(redirectTo, { replace: true });
    },
  });

  return {
    signOut: mutation.mutate,
    isPending: mutation.isPending,
  };
}

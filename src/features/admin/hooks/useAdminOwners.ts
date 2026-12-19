import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CreateOwnerInput, UpdateOwnerInput } from '@shared/schemas/auth';

import { adminService } from '../services/adminService.instance';

const OWNERS_KEY = ['admin', 'owners'] as const;
const PGS_KEY = ['admin', 'pgs'] as const;

function useInvalidateAdminData() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: OWNERS_KEY });
    void queryClient.invalidateQueries({ queryKey: PGS_KEY });
  };
}

export function useOwnerOverview() {
  return useQuery({
    queryKey: OWNERS_KEY,
    queryFn: () => adminService.listOverview(),
  });
}

export function useAdminPgs() {
  return useQuery({
    queryKey: PGS_KEY,
    queryFn: () => adminService.listPgs(),
  });
}

export function useCreateOwner() {
  const invalidate = useInvalidateAdminData();
  return useMutation({
    mutationFn: (input: CreateOwnerInput) => adminService.createOwner(input),
    onSuccess: invalidate,
  });
}

export function useUpdateOwner() {
  const invalidate = useInvalidateAdminData();
  return useMutation({
    mutationFn: ({ uid, input }: { uid: string; input: UpdateOwnerInput }) =>
      adminService.updateOwner(uid, input),
    onSuccess: invalidate,
  });
}

export function useDisableOwner() {
  const invalidate = useInvalidateAdminData();
  return useMutation({
    mutationFn: (uid: string) => adminService.disableOwner(uid),
    onSuccess: invalidate,
  });
}

export function useEnableOwner() {
  const invalidate = useInvalidateAdminData();
  return useMutation({
    mutationFn: (uid: string) => adminService.enableOwner(uid),
    onSuccess: invalidate,
  });
}

export function useDeleteOwner() {
  const invalidate = useInvalidateAdminData();
  return useMutation({
    mutationFn: (uid: string) => adminService.deleteOwner(uid),
    onSuccess: invalidate,
  });
}

export function useReissueTemporaryPassword() {
  const invalidate = useInvalidateAdminData();
  return useMutation({
    mutationFn: (uid: string) => adminService.reissueTemporaryPassword(uid),
    onSuccess: invalidate,
  });
}

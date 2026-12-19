import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { PgSettingsInput } from '@shared/schemas/pg';
import type { CreatePgFormInput, UpdatePgFormInput } from '@shared/schemas/pg';
import type { PgDetails } from '@shared/types/pg';

import { pgService } from '../services/pgService.instance';

const OWNER_PGS_KEY = ['owner', 'pgs'] as const;

export function pgDetailsQueryKey(pgId: string) {
  return ['pg', pgId, 'details'] as const;
}

export function usePgDetails(pgId: string | null) {
  return useQuery({
    queryKey: pgDetailsQueryKey(pgId ?? 'none'),
    queryFn: () => pgService.getDetails(pgId ?? ''),
    enabled: Boolean(pgId),
  });
}

function useApplyPgDetails() {
  const queryClient = useQueryClient();
  return (pg: PgDetails) => {
    queryClient.setQueryData(pgDetailsQueryKey(pg.id), pg);
    void queryClient.invalidateQueries({ queryKey: OWNER_PGS_KEY });
  };
}

export function useCreatePg() {
  const applyPg = useApplyPgDetails();
  return useMutation({
    mutationFn: (input: CreatePgFormInput) => pgService.createPg(input),
    onSuccess: applyPg,
  });
}

export function useUpdatePg() {
  const applyPg = useApplyPgDetails();
  return useMutation({
    mutationFn: ({ pgId, input }: { pgId: string; input: UpdatePgFormInput }) =>
      pgService.updatePg(pgId, input),
    onSuccess: applyPg,
  });
}

export function useUpdateFloorCount() {
  const queryClient = useQueryClient();
  const applyPg = useApplyPgDetails();
  return useMutation({
    mutationFn: ({ pgId, floorCount }: { pgId: string; floorCount: number }) =>
      pgService.updateFloorCount(pgId, floorCount),
    onSuccess: (pg, variables) => {
      applyPg(pg);
      void queryClient.invalidateQueries({ queryKey: ['pg', variables.pgId, 'floors'] });
    },
  });
}

export function useUpdatePgSettings() {
  const applyPg = useApplyPgDetails();
  return useMutation({
    mutationFn: ({ pgId, settings }: { pgId: string; settings: PgSettingsInput }) =>
      pgService.updatePgSettings(pgId, settings),
    onSuccess: applyPg,
  });
}

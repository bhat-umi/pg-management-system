import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  AdjustRentBillFormInput,
  CheckoutTenantFormInput,
  CreateTenantFormInput,
  UpdateTenantFormInput,
} from '@shared/schemas/billing';

import { tenantService } from '../services/tenantService.instance';

function tenantKey(pgId: string, tenantId: string) {
  return ['pg', pgId, 'tenant', tenantId] as const;
}

export function useTenants(pgId: string | null, search = '') {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'tenants', search],
    queryFn: () => tenantService.listActiveTenants(pgId ?? '', search),
    enabled: Boolean(pgId),
  });
}

export function useTenant(pgId: string | null, tenantId: string | null) {
  return useQuery({
    queryKey: tenantKey(pgId ?? 'none', tenantId ?? 'none'),
    queryFn: () => tenantService.getTenant(pgId ?? '', tenantId ?? ''),
    enabled: Boolean(pgId && tenantId),
  });
}

export function useTenantBills(pgId: string | null, tenantId: string | null) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'tenantBills', tenantId ?? 'none'],
    queryFn: () => tenantService.listBillsForTenant(pgId ?? '', tenantId ?? ''),
    enabled: Boolean(pgId && tenantId),
  });
}

export function useBillsForMonth(pgId: string | null, billingMonth: string) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'bills', billingMonth],
    queryFn: () => tenantService.listBillsForMonth(pgId ?? '', billingMonth),
    enabled: Boolean(pgId),
  });
}

export function useOpenBills(pgId: string | null) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'openBills'],
    queryFn: () => tenantService.listOpenBills(pgId ?? ''),
    enabled: Boolean(pgId),
  });
}

function useInvalidatePg(pgId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId] });
    void queryClient.invalidateQueries({ queryKey: ['owner', 'pgs'] });
  };
}

export function useCreateTenant(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: (input: CreateTenantFormInput) => tenantService.createTenant(pgId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateTenant(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ tenantId, input }: { tenantId: string; input: UpdateTenantFormInput }) =>
      tenantService.updateTenant(pgId, tenantId, input),
    onSuccess: invalidate,
  });
}

export function useCheckoutTenant(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ tenantId, input }: { tenantId: string; input: CheckoutTenantFormInput }) =>
      tenantService.checkoutTenant(pgId, tenantId, input),
    onSuccess: invalidate,
  });
}

export function useEnsureRentBills(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: (billingMonth: string) => tenantService.ensureRentBills(pgId, billingMonth),
    onSuccess: invalidate,
  });
}

export function useAdjustRentBill(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ billId, input }: { billId: string; input: AdjustRentBillFormInput }) =>
      tenantService.adjustRentBill(pgId, billId, input),
    onSuccess: invalidate,
  });
}

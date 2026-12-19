import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { RecordPaymentFormInput } from '@shared/schemas/payment';
import type { RentBillDetails } from '@shared/types/billing';

import { paymentService } from '../services/paymentService.instance';

export interface PaymentsFilter {
  tenantId?: string;
  collectedMonth?: string;
}

export function usePayments(pgId: string | null, filter: PaymentsFilter = {}) {
  const tenantId = filter.tenantId ?? 'all';
  const collectedMonth = filter.collectedMonth ?? 'all';
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'payments', tenantId, collectedMonth],
    queryFn: () => paymentService.listPayments(pgId ?? '', filter),
    enabled: Boolean(pgId),
  });
}

export function usePaymentsForMonth(pgId: string | null, collectedMonth: string) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'payments', 'all', collectedMonth],
    queryFn: () => paymentService.listPaymentsForMonth(pgId ?? '', collectedMonth),
    enabled: Boolean(pgId),
  });
}

export function useRecordPayment(pgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      bill,
      input,
    }: {
      bill: Pick<RentBillDetails, 'id' | 'balancePaise' | 'status'>;
      input: RecordPaymentFormInput;
    }) => paymentService.recordPayment(pgId, bill, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pg', pgId] });
      void queryClient.invalidateQueries({ queryKey: ['owner', 'pgs'] });
    },
  });
}

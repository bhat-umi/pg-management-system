import { useQuery } from '@tanstack/react-query';

import { paymentService } from '@/features/payments/services/paymentService.instance';
import { pgService } from '@/features/pg/services/pgService.instance';
import { tenantService } from '@/features/tenants/services/tenantService.instance';

import { buildDashboardSummary } from '../services/dashboardService';

export function useDashboardSummary(pgId: string | null, month: string) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'dashboard', month],
    queryFn: async () => {
      const id = pgId ?? '';
      const [pg, bills, payments] = await Promise.all([
        pgService.getDetails(id),
        tenantService.listBillsForMonth(id, month),
        paymentService.listPaymentsForMonth(id, month),
      ]);
      return buildDashboardSummary(pg, bills, payments, month);
    },
    enabled: Boolean(pgId),
  });
}

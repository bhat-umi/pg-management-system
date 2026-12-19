import { useQuery } from '@tanstack/react-query';

import { pgService } from '@/features/pg/services/pgService.instance';

export { buildMonthlyReport, downloadTextFile, rowsToCsv } from '../services/reportService';

export function usePgDetails(pgId: string | null) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'details'],
    queryFn: () => pgService.getDetails(pgId ?? ''),
    enabled: Boolean(pgId),
  });
}

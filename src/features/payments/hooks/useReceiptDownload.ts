import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { ERROR_CODES } from '@shared/constants/errors';
import type { PaymentRecord } from '@shared/types/billing';
import type { PgDetails } from '@shared/types/pg';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';
import { pgService } from '@/features/pg/services/pgService.instance';

import { downloadReceiptPdf } from '../services/receiptPdf';

function addressLine(pg: PgDetails): string {
  const { line1, line2, city, state, pincode } = pg.address;
  return [line1, line2, city, state, pincode]
    .filter((part) => part && part.trim() !== '')
    .join(', ');
}

export function useReceiptDownload(pgId: string | null) {
  const queryClient = useQueryClient();
  return useCallback(
    async (record: PaymentRecord): Promise<void> => {
      if (!pgId) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'Choose a PG first.');
      }
      if (!record.receipt) {
        throw new AppError(ERROR_CODES.RECEIPT_NOT_FOUND, 'This receipt was not found.');
      }
      try {
        const pg = await queryClient.fetchQuery({
          queryKey: ['pg', pgId, 'details'],
          queryFn: () => pgService.getDetails(pgId),
        });
        downloadReceiptPdf({
          receipt: record.receipt,
          payment: record.payment,
          pgName: pg.name,
          pgAddress: addressLine(pg),
          pgContact: pg.contactNumber,
        });
      } catch (error) {
        throw normalizeError(error);
      }
    },
    [pgId, queryClient],
  );
}

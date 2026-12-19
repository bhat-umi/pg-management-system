import { ERROR_CODES } from '@shared/constants/errors';
import type { PaymentRecord, RecordPaymentResult } from '@shared/types/billing';
import { monthInTimezone } from '@shared/utils/date';

import { AppError } from '@/lib/errors/app-error';
import { addDemoPayment } from '@/lib/demo/billing';
import { getDemoDb, updateDemoDb } from '@/lib/demo/store';
import { clone, nowIso } from '@/lib/demo/utils';

import type { PaymentRepository, RecordPaymentCommand } from './paymentRepository.interface';

export const demoPaymentRepository: PaymentRepository = {
  async recordPayment(input: RecordPaymentCommand): Promise<RecordPaymentResult> {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const bill = db.bills.find((item) => item.pgId === input.pgId && item.id === input.billId);
      if (!bill) {
        throw new AppError(ERROR_CODES.BILL_NOT_FOUND, 'This bill no longer exists.');
      }
      if (
        bill.status === 'paid' ||
        bill.status === 'void' ||
        bill.status === 'waived' ||
        bill.balancePaise <= 0
      ) {
        throw new AppError(ERROR_CODES.BILL_NOT_PAYABLE, 'This bill has no balance to pay.');
      }
      if (input.amountPaise > bill.balancePaise) {
        throw new AppError(
          ERROR_CODES.PAYMENT_EXCEEDS_BALANCE,
          'Payment cannot be more than the bill balance.',
          { fieldErrors: { amountRupees: 'Payment cannot be more than the bill balance.' } },
        );
      }
      const tenant = db.tenants.find(
        (item) => item.pgId === input.pgId && item.id === bill.tenantId,
      );
      if (!tenant) {
        throw new AppError(ERROR_CODES.TENANT_NOT_FOUND, 'This tenant no longer exists.');
      }

      const oldOutstanding = tenant.outstandingPaise;
      const now = nowIso();
      const collectedMonth = monthInTimezone(new Date(), pg.settings.timezone);
      const { payment, receipt } = addDemoPayment({
        db,
        pgId: input.pgId,
        bill,
        tenant,
        amountPaise: input.amountPaise,
        method: input.method,
        collectedMonth,
        paidAt: now,
        referenceNo: input.referenceNo,
        notes: input.notes,
        recordedBy: 'demo-owner',
      });
      pg.counts.outstandingRentPaise = Math.max(
        0,
        pg.counts.outstandingRentPaise - input.amountPaise,
      );
      if (oldOutstanding > 0 && tenant.outstandingPaise <= 0) {
        pg.counts.tenantsWithDues = Math.max(0, pg.counts.tenantsWithDues - 1);
      }
      pg.updatedAt = now;
      return { payment: clone(payment), receipt: clone(receipt), bill: clone(bill) };
    });
  },

  async listPayments(pgId, filter = {}) {
    const db = getDemoDb();
    const records: PaymentRecord[] = db.payments
      .filter(
        (payment) =>
          payment.pgId === pgId &&
          (filter.tenantId === undefined || payment.tenantId === filter.tenantId) &&
          (filter.collectedMonth === undefined || payment.collectedMonth === filter.collectedMonth),
      )
      .map((payment) => {
        const receiptId = payment.receiptId ?? payment.id;
        const receipt =
          db.receipts.find((item) => item.pgId === pgId && item.id === receiptId) ?? null;
        return { payment: clone(payment), receipt: receipt ? clone(receipt) : null };
      });
    return records;
  },
};

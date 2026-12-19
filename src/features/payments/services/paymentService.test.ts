import { describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import type { PaymentRecord, RecordPaymentResult, RentBillDetails } from '@shared/types/billing';

import { makeBill, makePayment, makeReceipt } from '@/test/fixtures';

import type {
  PaymentRepository,
  RecordPaymentCommand,
} from '../repositories/paymentRepository.interface';
import { PaymentService } from './paymentService';

const IDEMPOTENCY_KEY = '55555555-5555-4555-8555-555555555555';

function makeRepository() {
  return {
    recordPayment: vi.fn(async (input: RecordPaymentCommand): Promise<RecordPaymentResult> => ({
      payment: makePayment({ id: 'pay-2', amountPaise: input.amountPaise, method: input.method }),
      receipt: makeReceipt({ id: 'pay-2', paymentId: 'pay-2', amountPaise: input.amountPaise }),
      bill: makeBill(),
    })),
    listPayments: vi.fn(async () => [] as PaymentRecord[]),
  } satisfies PaymentRepository;
}

const BILL: Pick<RentBillDetails, 'id' | 'balancePaise' | 'status'> = {
  id: 'bill-1',
  balancePaise: 100_000,
  status: 'partial',
};

const VALID_INPUT = {
  amountRupees: '500',
  method: 'upi' as const,
  referenceNo: ' UPI123 ',
  notes: ' ',
};

describe('PaymentService', () => {
  it('blocks a payment above the bill balance before calling the repository', async () => {
    const repository = makeRepository();
    const service = new PaymentService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.recordPayment('pg-1', BILL, { ...VALID_INPUT, amountRupees: '1000.01' }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.PAYMENT_EXCEEDS_BALANCE,
      fieldErrors: { amountRupees: expect.any(String) },
    });
    expect(repository.recordPayment).not.toHaveBeenCalled();
  });

  it('accepts a payment equal to the bill balance and maps the command', async () => {
    const repository = makeRepository();
    const service = new PaymentService(repository, () => IDEMPOTENCY_KEY);

    const result = await service.recordPayment('pg-1', BILL, {
      ...VALID_INPUT,
      amountRupees: '1000',
      method: 'cash',
    });

    expect(repository.recordPayment).toHaveBeenCalledWith({
      pgId: 'pg-1',
      billId: 'bill-1',
      amountPaise: 100_000,
      method: 'cash',
      referenceNo: 'UPI123',
      notes: null,
      idempotencyKey: IDEMPOTENCY_KEY,
    });
    expect(result.receipt.id).toBe('pay-2');
  });

  it('blocks a bill with no balance', async () => {
    const repository = makeRepository();
    const service = new PaymentService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.recordPayment('pg-1', { ...BILL, status: 'paid', balancePaise: 0 }, VALID_INPUT),
    ).rejects.toMatchObject({ code: ERROR_CODES.BILL_NOT_PAYABLE });
    expect(repository.recordPayment).not.toHaveBeenCalled();
  });

  it('rejects a zero or invalid amount', async () => {
    const repository = makeRepository();
    const service = new PaymentService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.recordPayment('pg-1', BILL, { ...VALID_INPUT, amountRupees: '0' }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { amountRupees: expect.any(String) },
    });
    expect(repository.recordPayment).not.toHaveBeenCalled();
  });

  it('returns payment history sorted by paid time, newest first', async () => {
    const repository = makeRepository();
    repository.listPayments.mockResolvedValueOnce([
      { payment: makePayment({ id: 'p1', paidAt: '2026-12-01T10:00:00.000Z' }), receipt: null },
      {
        payment: makePayment({ id: 'p2', paidAt: '2026-12-10T10:00:00.000Z' }),
        receipt: makeReceipt(),
      },
    ]);
    const service = new PaymentService(repository, () => IDEMPOTENCY_KEY);

    const records = await service.listPaymentsForMonth('pg-1', '2026-12');

    expect(repository.listPayments).toHaveBeenCalledWith('pg-1', { collectedMonth: '2026-12' });
    expect(records.map((item) => item.payment.id)).toEqual(['p2', 'p1']);
  });
});

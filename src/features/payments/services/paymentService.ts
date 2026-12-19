import { ERROR_CODES } from '@shared/constants/errors';
import {
  recordPaymentCallableSchema,
  recordPaymentFormSchema,
  type RecordPaymentFormInput,
} from '@shared/schemas/payment';
import { billingMonthSchema } from '@shared/schemas/billing';
import type { PaymentRecord, RecordPaymentResult, RentBillDetails } from '@shared/types/billing';
import { parseRupeesToPaise } from '@shared/utils/pg';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type {
  PaymentListFilter,
  PaymentRepository,
} from '../repositories/paymentRepository.interface';

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export class PaymentService {
  constructor(
    private readonly repository: PaymentRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async recordPayment(
    pgId: string,
    bill: Pick<RentBillDetails, 'id' | 'balancePaise' | 'status'>,
    input: RecordPaymentFormInput,
  ): Promise<RecordPaymentResult> {
    const form = recordPaymentFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const amountPaise = parseRupeesToPaise(form.data.amountRupees);
    if (amountPaise === null) {
      throw validationError({ amountRupees: 'Enter a valid amount.' });
    }

    if (
      bill.status === 'paid' ||
      bill.status === 'void' ||
      bill.status === 'waived' ||
      bill.balancePaise <= 0
    ) {
      throw new AppError(ERROR_CODES.BILL_NOT_PAYABLE, 'This bill has no balance to pay.');
    }
    if (amountPaise > bill.balancePaise) {
      throw new AppError(
        ERROR_CODES.PAYMENT_EXCEEDS_BALANCE,
        'Payment cannot be more than the bill balance.',
        { fieldErrors: { amountRupees: 'Payment cannot be more than the bill balance.' } },
      );
    }

    const referenceNo = form.data.referenceNo.trim();
    const notes = form.data.notes.trim();
    const parsed = recordPaymentCallableSchema.safeParse({
      pgId,
      billId: bill.id,
      amountPaise,
      method: form.data.method,
      referenceNo: referenceNo === '' ? null : referenceNo,
      notes: notes === '' ? null : notes,
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      return await this.repository.recordPayment(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async listPayments(pgId: string, filter: PaymentListFilter = {}): Promise<PaymentRecord[]> {
    if (filter.collectedMonth !== undefined) {
      const month = billingMonthSchema.safeParse(filter.collectedMonth);
      if (!month.success) {
        throw validationError(zodFieldErrors(month.error));
      }
    }
    try {
      const records = await this.repository.listPayments(pgId, filter);
      return [...records].sort((left, right) =>
        String(right.payment.paidAt ?? '').localeCompare(String(left.payment.paidAt ?? '')),
      );
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async listPaymentsForMonth(pgId: string, collectedMonth: string): Promise<PaymentRecord[]> {
    const month = billingMonthSchema.safeParse(collectedMonth);
    if (!month.success) {
      throw validationError(zodFieldErrors(month.error));
    }
    return this.listPayments(pgId, { collectedMonth: month.data });
  }
}

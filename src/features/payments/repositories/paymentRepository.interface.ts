import type { ManualPaymentMethod } from '@shared/constants/billing';
import type { PaymentRecord, RecordPaymentResult } from '@shared/types/billing';

export interface RecordPaymentCommand {
  pgId: string;
  billId: string;
  amountPaise: number;
  method: ManualPaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  idempotencyKey: string;
}

export interface PaymentListFilter {
  tenantId?: string;
  collectedMonth?: string;
}

export interface PaymentRepository {
  recordPayment(input: RecordPaymentCommand): Promise<RecordPaymentResult>;
  listPayments(pgId: string, filter?: PaymentListFilter): Promise<PaymentRecord[]>;
}

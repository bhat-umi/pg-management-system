import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { PaymentDetails, ReceiptDetails } from '../../../../shared/types/billing';

import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { toIsoString } from '../pg/helpers';

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function paymentFromData(paymentId: string, raw: Record<string, unknown>): PaymentDetails {
  return {
    id: paymentId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    tenantId: typeof raw.tenantId === 'string' ? raw.tenantId : '',
    tenantName: typeof raw.tenantName === 'string' ? raw.tenantName : '',
    billId: typeof raw.billId === 'string' ? raw.billId : '',
    billingMonth: typeof raw.billingMonth === 'string' ? raw.billingMonth : '',
    kind: raw.kind === 'reversal' ? 'reversal' : 'payment',
    amountPaise: readNumber(raw.amountPaise),
    method: typeof raw.method === 'string' ? (raw.method as PaymentDetails['method']) : 'cash',
    paidAt: toIsoString(raw.paidAt),
    collectedMonth: typeof raw.collectedMonth === 'string' ? raw.collectedMonth : '',
    referenceNo: typeof raw.referenceNo === 'string' ? raw.referenceNo : null,
    notes: typeof raw.notes === 'string' ? raw.notes : null,
    status: raw.status === 'reversed' ? 'reversed' : 'completed',
    reversalOfPaymentId:
      typeof raw.reversalOfPaymentId === 'string' ? raw.reversalOfPaymentId : null,
    reversedByPaymentId:
      typeof raw.reversedByPaymentId === 'string' ? raw.reversedByPaymentId : null,
    receiptId: typeof raw.receiptId === 'string' ? raw.receiptId : null,
    recordedBy: typeof raw.recordedBy === 'string' ? raw.recordedBy : '',
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export function receiptFromData(receiptId: string, raw: Record<string, unknown>): ReceiptDetails {
  return {
    id: receiptId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    paymentId: typeof raw.paymentId === 'string' ? raw.paymentId : '',
    kind: raw.kind === 'credit_note' ? 'credit_note' : 'receipt',
    receiptNumber: typeof raw.receiptNumber === 'string' ? raw.receiptNumber : '',
    tenantId: typeof raw.tenantId === 'string' ? raw.tenantId : '',
    tenantName: typeof raw.tenantName === 'string' ? raw.tenantName : '',
    billingMonth: typeof raw.billingMonth === 'string' ? raw.billingMonth : '',
    amountPaise: readNumber(raw.amountPaise),
    status:
      raw.status === 'pending' || raw.status === 'failed' || raw.status === 'void'
        ? raw.status
        : 'generated',
    storagePath: typeof raw.storagePath === 'string' ? raw.storagePath : null,
    fileName: typeof raw.fileName === 'string' ? raw.fileName : null,
    error: typeof raw.error === 'string' ? raw.error : null,
    generatedAt: toIsoString(raw.generatedAt),
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
  };
}

export async function readPayment(pgId: string, paymentId: string): Promise<PaymentDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('payments').doc(paymentId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError('not-found', ERROR_CODES.REQUEST_FAILED, 'This payment was not found.');
  }
  return paymentFromData(paymentId, data);
}

export async function readReceipt(pgId: string, receiptId: string): Promise<ReceiptDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('receipts').doc(receiptId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.RECEIPT_NOT_FOUND,
      'This receipt was not found.',
    );
  }
  return receiptFromData(receiptId, data);
}

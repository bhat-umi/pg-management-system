import type { PaymentMethod } from '@shared/constants/billing';
import type {
  PaymentDetails,
  ReceiptDetails,
  RentBillDetails,
  TenantDetails,
} from '@shared/types/billing';
import { deriveBillStatus, receiptCounterName } from '@shared/utils/billing';
import { receiptNumberForMonth } from '@shared/utils/date';

import { newDemoId } from './store';
import type { DemoDb } from './types';

export interface AddDemoPaymentInput {
  db: DemoDb;
  pgId: string;
  bill: RentBillDetails;
  tenant: TenantDetails;
  amountPaise: number;
  method: PaymentMethod;
  collectedMonth: string;
  paidAt: string;
  referenceNo: string | null;
  notes: string | null;
  recordedBy: string;
}

export function addDemoPayment(input: AddDemoPaymentInput): {
  payment: PaymentDetails;
  receipt: ReceiptDetails;
} {
  const { db, pgId, bill, tenant, amountPaise, method, collectedMonth, paidAt } = input;
  const counterKey = `${pgId}:${receiptCounterName(collectedMonth)}`;
  const sequence = (db.counters[counterKey] ?? 0) + 1;
  db.counters[counterKey] = sequence;
  const receiptNumber = receiptNumberForMonth(collectedMonth, sequence);

  const oldPaid = bill.amountPaidPaise;
  const newPaid = oldPaid + amountPaise;
  const newBalance = bill.amountDuePaise - newPaid;
  const status = deriveBillStatus(bill.amountDuePaise, newPaid, false);

  bill.amountPaidPaise = newPaid;
  bill.balancePaise = newBalance;
  bill.status = status;
  bill.lastPaymentAt = paidAt;
  bill.paidAt = newBalance === 0 ? (bill.paidAt ?? paidAt) : null;
  bill.updatedAt = paidAt;

  tenant.outstandingPaise = Math.max(0, tenant.outstandingPaise - amountPaise);
  tenant.hasDues = tenant.outstandingPaise > 0;
  tenant.updatedAt = paidAt;

  const paymentId = newDemoId('pay');
  const payment: PaymentDetails = {
    id: paymentId,
    pgId,
    tenantId: tenant.id,
    tenantName: tenant.fullName,
    billId: bill.id,
    billingMonth: bill.billingMonth,
    kind: 'payment',
    amountPaise,
    method,
    paidAt,
    collectedMonth,
    referenceNo: input.referenceNo,
    notes: input.notes,
    status: 'completed',
    reversalOfPaymentId: null,
    reversedByPaymentId: null,
    receiptId: paymentId,
    recordedBy: input.recordedBy,
    createdAt: paidAt,
    updatedAt: paidAt,
  };
  if (method !== 'deposit_adjustment') {
    tenant.lastPayment = {
      paymentId,
      paidAt,
      amountPaise,
      method,
      billingMonth: bill.billingMonth,
    };
  }

  const receipt: ReceiptDetails = {
    id: paymentId,
    pgId,
    paymentId,
    kind: 'receipt',
    receiptNumber,
    tenantId: tenant.id,
    tenantName: tenant.fullName,
    billingMonth: bill.billingMonth,
    amountPaise,
    status: 'generated',
    storagePath: null,
    fileName: `${receiptNumber}.pdf`,
    error: null,
    generatedAt: paidAt,
    createdAt: paidAt,
    updatedAt: paidAt,
    createdBy: input.recordedBy,
  };

  db.payments.push(payment);
  db.receipts.push(receipt);
  return { payment, receipt };
}

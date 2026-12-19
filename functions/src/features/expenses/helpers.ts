import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { ExpenseDetails } from '../../../../shared/types/expenses';

import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { toIsoString } from '../pg/helpers';

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function expenseFromData(expenseId: string, raw: Record<string, unknown>): ExpenseDetails {
  return {
    id: expenseId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    category: raw.category as ExpenseDetails['category'],
    amountPaise: readNumber(raw.amountPaise),
    expenseDate: typeof raw.expenseDate === 'string' ? raw.expenseDate : '',
    billingMonth: typeof raw.billingMonth === 'string' ? raw.billingMonth : '',
    vendor: typeof raw.vendor === 'string' ? raw.vendor : null,
    description: typeof raw.description === 'string' ? raw.description : '',
    paymentMethod: raw.paymentMethod as ExpenseDetails['paymentMethod'],
    referenceNo: typeof raw.referenceNo === 'string' ? raw.referenceNo : null,
    receiptStoragePath: typeof raw.receiptStoragePath === 'string' ? raw.receiptStoragePath : null,
    receiptFileName: typeof raw.receiptFileName === 'string' ? raw.receiptFileName : null,
    status: raw.status === 'void' ? 'void' : 'active',
    voidedAt: toIsoString(raw.voidedAt),
    voidedBy: typeof raw.voidedBy === 'string' ? raw.voidedBy : null,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
  };
}

export async function readExpense(pgId: string, expenseId: string): Promise<ExpenseDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('expenses').doc(expenseId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.REQUEST_FAILED,
      'This expense no longer exists.',
    );
  }
  return expenseFromData(expenseId, data);
}

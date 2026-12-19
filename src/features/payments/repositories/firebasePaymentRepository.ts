import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';

import { ERROR_CODES } from '@shared/constants/errors';
import type {
  PaymentDetails,
  PaymentRecord,
  ReceiptDetails,
  RecordPaymentResult,
} from '@shared/types/billing';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type { PaymentRepository, RecordPaymentCommand } from './paymentRepository.interface';

function toPlain<T>(value: unknown): T {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString() as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toPlain<unknown>(item)) as T;
  }
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = toPlain<unknown>(entry);
    }
    return result as T;
  }
  return value as T;
}

function mapDocument<T>(id: string, data: DocumentData): T {
  return { ...toPlain<T>(data), id };
}

export const firebasePaymentRepository: PaymentRepository = {
  async recordPayment(input: RecordPaymentCommand): Promise<RecordPaymentResult> {
    try {
      return await callFunction<RecordPaymentCommand, RecordPaymentResult>('recordPayment', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listPayments(pgId, filter = {}) {
    try {
      const db = getFirebaseDb();
      const constraints = [];
      if (filter.tenantId) {
        constraints.push(where('tenantId', '==', filter.tenantId));
      }
      if (filter.collectedMonth) {
        constraints.push(where('collectedMonth', '==', filter.collectedMonth));
      }
      constraints.push(orderBy('paidAt', 'desc'));
      if (!filter.tenantId && !filter.collectedMonth) {
        constraints.push(limit(100));
      }

      const snapshot = await getDocs(
        query(collection(db, 'pgs', pgId, 'payments'), ...constraints),
      );

      const records = await Promise.all(
        snapshot.docs.map(async (item) => {
          const payment = mapDocument<PaymentDetails>(item.id, item.data());
          const receiptId = payment.receiptId ?? payment.id;
          const receiptSnapshot = await getDoc(doc(db, 'pgs', pgId, 'receipts', receiptId));
          const receipt = receiptSnapshot.exists()
            ? mapDocument<ReceiptDetails>(receiptSnapshot.id, receiptSnapshot.data())
            : null;
          return { payment, receipt } satisfies PaymentRecord;
        }),
      );
      return records;
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

export function missingReceiptError(): AppError {
  return new AppError(ERROR_CODES.RECEIPT_NOT_FOUND, 'This receipt was not found.');
}

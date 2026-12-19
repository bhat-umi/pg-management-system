import {
  collection,
  getDocs,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { deleteObject, ref, uploadBytes } from 'firebase/storage';

import { ERROR_CODES } from '@shared/constants/errors';
import type {
  ExpenseDetails,
  ExpenseReceiptUrl,
  FinalizeExpenseReceiptCommand,
  GetExpenseReceiptUrlCommand,
} from '@shared/types/expenses';
import {
  expenseReceiptStoragePath,
  isExpenseReceiptContentType,
  sanitizeExpenseReceiptFileName,
} from '@shared/utils/expenseReceipt';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';
import { getFirebaseStorage } from '@/lib/firebase/storage';

import type {
  CreateExpenseCommand,
  ExpenseRepository,
  UpdateExpenseCommand,
  UploadExpenseReceiptInput,
  VoidExpenseCommand,
} from './expenseRepository.interface';

function newReceiptId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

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

export const firebaseExpenseRepository: ExpenseRepository = {
  async listExpenses(pgId, billingMonth) {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'pgs', pgId, 'expenses'),
          where('billingMonth', '==', billingMonth),
        ),
      );
      const items = snapshot.docs.map((doc) => mapDocument<ExpenseDetails>(doc.id, doc.data()));
      return items.sort((left, right) => right.expenseDate.localeCompare(left.expenseDate));
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createExpense(input: CreateExpenseCommand) {
    try {
      return await callFunction<CreateExpenseCommand, ExpenseDetails>('createExpense', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updateExpense(input: UpdateExpenseCommand) {
    try {
      return await callFunction<UpdateExpenseCommand, ExpenseDetails>('updateExpense', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async voidExpense(input: VoidExpenseCommand) {
    try {
      return await callFunction<VoidExpenseCommand, ExpenseDetails>('voidExpense', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async uploadReceipt(input: UploadExpenseReceiptInput) {
    if (!isExpenseReceiptContentType(input.file.type)) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Use a PDF, JPG, PNG, or WebP file for the receipt.',
      );
    }
    const storagePath = expenseReceiptStoragePath(
      input.pgId,
      input.expenseId,
      newReceiptId(),
      input.file.type,
    );
    const storageRef = ref(getFirebaseStorage(), storagePath);
    const fileName = sanitizeExpenseReceiptFileName(input.file.name, input.file.type);
    try {
      await uploadBytes(storageRef, input.file, { contentType: input.file.type });
      return await callFunction<FinalizeExpenseReceiptCommand, ExpenseDetails>(
        'finalizeExpenseReceipt',
        {
          pgId: input.pgId,
          expenseId: input.expenseId,
          storagePath,
          fileName,
          contentType: input.file.type,
          sizeBytes: input.file.size,
        },
      );
    } catch (error) {
      try {
        await deleteObject(storageRef);
      } catch {
        // The upload may not exist. Keep the original error.
      }
      throw normalizeError(error);
    }
  },

  async getReceiptUrl(input: GetExpenseReceiptUrlCommand): Promise<ExpenseReceiptUrl> {
    try {
      return await callFunction<GetExpenseReceiptUrlCommand, ExpenseReceiptUrl>(
        'getExpenseReceiptUrl',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

export function missingExpenseError(): AppError {
  return new AppError(ERROR_CODES.REQUEST_FAILED, 'This expense no longer exists.');
}

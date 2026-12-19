import { ERROR_CODES } from '@shared/constants/errors';
import type {
  ExpenseDetails,
  ExpenseReceiptUrl,
  GetExpenseReceiptUrlCommand,
} from '@shared/types/expenses';
import { billingMonthOfDate } from '@shared/utils/date';
import {
  expenseReceiptStoragePath,
  sanitizeExpenseReceiptFileName,
} from '@shared/utils/expenseReceipt';

import { AppError } from '@/lib/errors/app-error';
import {
  getDemoReceiptFile,
  putDemoReceiptFile,
  removeDemoReceiptFile,
} from '@/lib/demo/receiptFiles';
import { getDemoDb, newDemoId, updateDemoDb } from '@/lib/demo/store';
import type { DemoDb, DemoExpense } from '@/lib/demo/types';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  CreateExpenseCommand,
  ExpenseRepository,
  UpdateExpenseCommand,
  UploadExpenseReceiptInput,
  VoidExpenseCommand,
} from './expenseRepository.interface';

function toExpense(item: DemoExpense): ExpenseDetails {
  return {
    id: item.id,
    pgId: item.pgId,
    category: item.category,
    amountPaise: item.amountPaise,
    expenseDate: item.expenseDate,
    billingMonth: item.billingMonth,
    vendor: item.vendor,
    description: item.description,
    paymentMethod: item.paymentMethod,
    referenceNo: item.referenceNo,
    receiptStoragePath: item.receiptStoragePath,
    receiptFileName: item.receiptFileName,
    status: item.status,
    voidedAt: item.voidedAt,
    voidedBy: item.voidedBy,
    createdBy: item.createdBy,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export const demoExpenseRepository: ExpenseRepository = {
  async listExpenses(pgId, billingMonth) {
    return clone(
      getDemoDb()
        .expenses.filter((item) => item.pgId === pgId && item.billingMonth === billingMonth)
        .map(toExpense),
    );
  },

  async createExpense(input: CreateExpenseCommand) {
    return updateDemoDb((db: DemoDb) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const now = nowIso();
      const item: DemoExpense = {
        id: newDemoId('expense'),
        pgId: input.pgId,
        category: input.category,
        amountPaise: input.amountPaise,
        expenseDate: input.expenseDate,
        billingMonth: billingMonthOfDate(input.expenseDate),
        vendor: input.vendor,
        description: input.description,
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo,
        receiptStoragePath: null,
        receiptFileName: null,
        status: 'active',
        voidedAt: null,
        voidedBy: null,
        createdBy: 'demo-owner',
        createdAt: now,
        updatedAt: now,
      };
      db.expenses.push(item);
      pg.updatedAt = now;
      return clone(toExpense(item));
    });
  },

  async updateExpense(input: UpdateExpenseCommand) {
    return updateDemoDb((db: DemoDb) => {
      const item = db.expenses.find(
        (entry) => entry.pgId === input.pgId && entry.id === input.expenseId,
      );
      if (!item) {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This expense no longer exists.');
      }
      if (item.status === 'void') {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'A void expense cannot be edited.');
      }
      const pg = db.pgs.find((entry) => entry.id === input.pgId);
      const now = nowIso();
      item.category = input.category;
      item.amountPaise = input.amountPaise;
      item.expenseDate = input.expenseDate;
      item.billingMonth = billingMonthOfDate(input.expenseDate);
      item.vendor = input.vendor;
      item.description = input.description;
      item.paymentMethod = input.paymentMethod;
      item.referenceNo = input.referenceNo;
      item.updatedAt = now;
      if (pg) pg.updatedAt = now;
      return clone(toExpense(item));
    });
  },

  async voidExpense(input: VoidExpenseCommand) {
    return updateDemoDb((db: DemoDb) => {
      const item = db.expenses.find(
        (entry) => entry.pgId === input.pgId && entry.id === input.expenseId,
      );
      if (!item) {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This expense no longer exists.');
      }
      if (item.status === 'void') {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This expense is already void.');
      }
      const pg = db.pgs.find((entry) => entry.id === input.pgId);
      const now = nowIso();
      item.status = 'void';
      item.voidedAt = now;
      item.voidedBy = 'demo-owner';
      item.updatedAt = now;
      if (pg) pg.updatedAt = now;
      return clone(toExpense(item));
    });
  },

  async uploadReceipt(input: UploadExpenseReceiptInput) {
    return updateDemoDb((db: DemoDb) => {
      const item = db.expenses.find(
        (entry) => entry.pgId === input.pgId && entry.id === input.expenseId,
      );
      if (!item) {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This expense no longer exists.');
      }
      if (item.status === 'void') {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'A void expense cannot get a receipt.');
      }
      const fileName = sanitizeExpenseReceiptFileName(input.file.name, input.file.type);
      const storagePath = expenseReceiptStoragePath(
        input.pgId,
        input.expenseId,
        newDemoId('receipt'),
        input.file.type,
      );
      const previousPath = item.receiptStoragePath;
      putDemoReceiptFile(storagePath, input.file, fileName);
      const pg = db.pgs.find((entry) => entry.id === input.pgId);
      const now = nowIso();
      item.receiptStoragePath = storagePath;
      item.receiptFileName = fileName;
      item.updatedAt = now;
      if (pg) pg.updatedAt = now;
      if (previousPath && previousPath !== storagePath) {
        removeDemoReceiptFile(previousPath);
      }
      return clone(toExpense(item));
    });
  },

  async getReceiptUrl(input: GetExpenseReceiptUrlCommand): Promise<ExpenseReceiptUrl> {
    const item = getDemoDb().expenses.find(
      (entry) => entry.pgId === input.pgId && entry.id === input.expenseId,
    );
    if (!item) {
      throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This expense no longer exists.');
    }
    if (!item.receiptStoragePath) {
      throw new AppError(ERROR_CODES.RECEIPT_NOT_FOUND, 'This expense has no receipt yet.');
    }
    const file = getDemoReceiptFile(item.receiptStoragePath);
    if (!file || !file.url) {
      throw new AppError(
        ERROR_CODES.RECEIPT_NOT_FOUND,
        'This receipt file is not available in the demo. Upload it again.',
      );
    }
    return {
      url: file.url,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      fileName: item.receiptFileName ?? file.fileName,
    };
  },
};

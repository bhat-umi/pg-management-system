import { ERROR_CODES } from '@shared/constants/errors';
import { EXPENSE_RECEIPT_MAX_BYTES } from '@shared/constants/expenses';
import {
  createExpenseCallableSchema,
  expenseFormSchema,
  expenseMonthSchema,
  getExpenseReceiptUrlCallableSchema,
  updateExpenseCallableSchema,
  voidExpenseCallableSchema,
  type ExpenseFormInput,
} from '@shared/schemas/expenses';
import type { ExpenseDetails, ExpenseReceiptUrl } from '@shared/types/expenses';
import { isExpenseReceiptContentType } from '@shared/utils/expenseReceipt';
import { parseRupeesToPaise } from '@shared/utils/pg';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type { ExpenseRepository } from '../repositories/expenseRepository.interface';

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

export class ExpenseService {
  constructor(
    private readonly repository: ExpenseRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listExpenses(pgId: string, billingMonth: string): Promise<ExpenseDetails[]> {
    const month = expenseMonthSchema.safeParse(billingMonth);
    if (!month.success) {
      throw validationError({ billingMonth: 'Choose a valid month.' });
    }
    try {
      const items = await this.repository.listExpenses(pgId, month.data);
      return [...items].sort((left, right) => right.expenseDate.localeCompare(left.expenseDate));
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async createExpense(pgId: string, input: ExpenseFormInput): Promise<ExpenseDetails> {
    const form = expenseFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const amountPaise = parseRupeesToPaise(form.data.amountRupees);
    if (amountPaise === null) {
      throw validationError({ amountRupees: 'Enter a valid amount.' });
    }
    const parsed = createExpenseCallableSchema.safeParse({
      pgId,
      category: form.data.category,
      amountPaise,
      expenseDate: form.data.expenseDate,
      vendor: form.data.vendor.trim() === '' ? null : form.data.vendor.trim(),
      description: form.data.description,
      paymentMethod: form.data.paymentMethod,
      referenceNo: form.data.referenceNo.trim() === '' ? null : form.data.referenceNo.trim(),
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.createExpense(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updateExpense(
    pgId: string,
    expenseId: string,
    input: ExpenseFormInput,
  ): Promise<ExpenseDetails> {
    const form = expenseFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const amountPaise = parseRupeesToPaise(form.data.amountRupees);
    if (amountPaise === null) {
      throw validationError({ amountRupees: 'Enter a valid amount.' });
    }
    const parsed = updateExpenseCallableSchema.safeParse({
      pgId,
      expenseId,
      category: form.data.category,
      amountPaise,
      expenseDate: form.data.expenseDate,
      vendor: form.data.vendor.trim() === '' ? null : form.data.vendor.trim(),
      description: form.data.description,
      paymentMethod: form.data.paymentMethod,
      referenceNo: form.data.referenceNo.trim() === '' ? null : form.data.referenceNo.trim(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.updateExpense(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async voidExpense(pgId: string, expenseId: string, reason: string): Promise<ExpenseDetails> {
    const parsed = voidExpenseCallableSchema.safeParse({
      pgId,
      expenseId,
      reason,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.voidExpense(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async uploadReceipt(pgId: string, expenseId: string, file: File): Promise<ExpenseDetails> {
    if (!isExpenseReceiptContentType(file.type)) {
      throw validationError({ receipt: 'Use a PDF, JPG, PNG, or WebP file for the receipt.' });
    }
    if (file.size <= 0) {
      throw validationError({ receipt: 'Choose a receipt file.' });
    }
    if (file.size > EXPENSE_RECEIPT_MAX_BYTES) {
      throw validationError({ receipt: 'The receipt must be 5 MB or smaller.' });
    }
    try {
      return await this.repository.uploadReceipt({ pgId, expenseId, file });
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async getReceiptUrl(pgId: string, expenseId: string): Promise<ExpenseReceiptUrl> {
    const parsed = getExpenseReceiptUrlCallableSchema.safeParse({ pgId, expenseId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.getReceiptUrl(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

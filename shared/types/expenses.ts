export const EXPENSE_CATEGORIES = [
  'electricity',
  'water',
  'maintenance',
  'salary',
  'internet',
  'supplies',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_PAYMENT_METHODS = [
  'cash',
  'upi',
  'card',
  'bank_transfer',
  'cheque',
  'other',
] as const;
export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export const EXPENSE_STATUSES = ['active', 'void'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export interface ExpenseDetails {
  id: string;
  pgId: string;
  category: ExpenseCategory;
  amountPaise: number;
  expenseDate: string;
  billingMonth: string;
  vendor: string | null;
  description: string;
  paymentMethod: ExpensePaymentMethod;
  referenceNo: string | null;
  receiptStoragePath: string | null;
  receiptFileName: string | null;
  status: ExpenseStatus;
  voidedAt: string | null;
  voidedBy: string | null;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateExpenseCommand {
  pgId: string;
  category: ExpenseCategory;
  amountPaise: number;
  expenseDate: string;
  vendor: string | null;
  description: string;
  paymentMethod: ExpensePaymentMethod;
  referenceNo: string | null;
  idempotencyKey: string;
}

export interface UpdateExpenseCommand {
  pgId: string;
  expenseId: string;
  category: ExpenseCategory;
  amountPaise: number;
  expenseDate: string;
  vendor: string | null;
  description: string;
  paymentMethod: ExpensePaymentMethod;
  referenceNo: string | null;
}

export interface VoidExpenseCommand {
  pgId: string;
  expenseId: string;
  reason: string;
}

export interface FinalizeExpenseReceiptCommand {
  pgId: string;
  expenseId: string;
  storagePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface GetExpenseReceiptUrlCommand {
  pgId: string;
  expenseId: string;
}

export interface ExpenseReceiptUrl {
  url: string;
  expiresAt: string;
  fileName: string;
}

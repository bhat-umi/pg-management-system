import type {
  CreateExpenseCommand,
  ExpenseDetails,
  ExpenseReceiptUrl,
  GetExpenseReceiptUrlCommand,
  UpdateExpenseCommand,
  VoidExpenseCommand,
} from '@shared/types/expenses';

export type {
  CreateExpenseCommand,
  GetExpenseReceiptUrlCommand,
  UpdateExpenseCommand,
  VoidExpenseCommand,
};

export interface UploadExpenseReceiptInput {
  pgId: string;
  expenseId: string;
  file: File;
}

export interface ExpenseRepository {
  listExpenses(pgId: string, billingMonth: string): Promise<ExpenseDetails[]>;
  createExpense(input: CreateExpenseCommand): Promise<ExpenseDetails>;
  updateExpense(input: UpdateExpenseCommand): Promise<ExpenseDetails>;
  voidExpense(input: VoidExpenseCommand): Promise<ExpenseDetails>;
  uploadReceipt(input: UploadExpenseReceiptInput): Promise<ExpenseDetails>;
  getReceiptUrl(input: GetExpenseReceiptUrlCommand): Promise<ExpenseReceiptUrl>;
}

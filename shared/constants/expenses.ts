export const EXPENSE_RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export const EXPENSE_RECEIPT_CONTENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type ExpenseReceiptContentType = (typeof EXPENSE_RECEIPT_CONTENT_TYPES)[number];

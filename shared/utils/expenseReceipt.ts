import {
  EXPENSE_RECEIPT_CONTENT_TYPES,
  type ExpenseReceiptContentType,
} from '../constants/expenses';

export function isExpenseReceiptContentType(value: string): value is ExpenseReceiptContentType {
  return (EXPENSE_RECEIPT_CONTENT_TYPES as readonly string[]).includes(value);
}

export function expenseReceiptExtension(contentType: string): string {
  switch (contentType) {
    case 'application/pdf':
      return 'pdf';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
    default:
      return 'jpg';
  }
}

export function sanitizeExpenseReceiptFileName(name: string, contentType: string): string {
  const fallback = `receipt.${expenseReceiptExtension(contentType)}`;
  const cleaned = name
    .replace(/[\\/]/g, '-')
    .split('')
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .trim();
  return (cleaned || fallback).slice(0, 120);
}

export function expenseReceiptStoragePath(
  pgId: string,
  expenseId: string,
  uniqueId: string,
  contentType: string,
): string {
  const extension = expenseReceiptExtension(contentType);
  return `pgs/${pgId}/expenses/${expenseId}/${uniqueId}.${extension}`;
}

export function isExpenseReceiptPathFor(
  storagePath: string,
  pgId: string,
  expenseId: string,
): boolean {
  const prefix = `pgs/${pgId}/expenses/${expenseId}/`;
  if (!storagePath.startsWith(prefix)) return false;
  const fileName = storagePath.slice(prefix.length);
  return fileName.length > 0 && !fileName.includes('/');
}

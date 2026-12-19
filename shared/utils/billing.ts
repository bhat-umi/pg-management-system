import type { BillStatus } from '../constants/billing';

export function deriveBillStatus(
  amountDuePaise: number,
  amountPaidPaise: number,
  isVoid = false,
): BillStatus {
  if (isVoid) {
    return 'void';
  }
  const balancePaise = amountDuePaise - amountPaidPaise;
  if (amountDuePaise === 0 && amountPaidPaise === 0) {
    return 'waived';
  }
  if (balancePaise <= 0 && amountPaidPaise > 0) {
    return 'paid';
  }
  if (amountPaidPaise > 0) {
    return 'partial';
  }
  return 'unpaid';
}

export function receiptCounterName(month: string): string {
  return `receipt_R_${month.replace('-', '')}`;
}

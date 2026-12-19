export const TENANT_STATUSES = ['active', 'checked_out'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const BILL_STATUSES = ['unpaid', 'partial', 'paid', 'waived', 'void'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export const MANUAL_PAYMENT_METHODS = [
  'cash',
  'upi',
  'card',
  'bank_transfer',
  'cheque',
  'other',
] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const PAYMENT_METHODS = [...MANUAL_PAYMENT_METHODS, 'deposit_adjustment'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const REFUND_METHODS = ['cash', 'upi', 'bank_transfer', 'cheque', 'other'] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
  other: 'Other',
  deposit_adjustment: 'Deposit adjustment',
};

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  unpaid: 'Unpaid',
  partial: 'Partial',
  paid: 'Paid',
  waived: 'Waived',
  void: 'Void',
};

export const BILLING_LIMITS = {
  maxMoneyPaise: 100_000_000,
  maxDeductions: 20,
  maxReceiptSequence: 999_999,
} as const;

import { describe, expect, it } from 'vitest';

import { deriveBillStatus, receiptCounterName } from './billing';
import {
  addMonthsToBillingMonth,
  currentBillingMonth,
  dueDateForBillingMonth,
  formatBillingMonth,
  isValidBillingMonth,
  isValidDateOnly,
  monthInTimezone,
  receiptNumberForMonth,
} from './date';

describe('billing helpers', () => {
  it('derives bill status from due and paid amounts', () => {
    expect(deriveBillStatus(750_000, 0)).toBe('unpaid');
    expect(deriveBillStatus(750_000, 300_000)).toBe('partial');
    expect(deriveBillStatus(750_000, 750_000)).toBe('paid');
    expect(deriveBillStatus(0, 0)).toBe('waived');
    expect(deriveBillStatus(750_000, 750_000, true)).toBe('void');
  });

  it('builds receipt counter names and numbers', () => {
    expect(receiptCounterName('2026-12')).toBe('receipt_R_202612');
    expect(receiptNumberForMonth('2026-12', 1)).toBe('R-202612-000001');
    expect(receiptNumberForMonth('2026-12', 42)).toBe('R-202612-000042');
  });
});

describe('date helpers', () => {
  it('validates date only strings and billing months', () => {
    expect(isValidDateOnly('2026-12-19')).toBe(true);
    expect(isValidDateOnly('2026-02-30')).toBe(false);
    expect(isValidBillingMonth('2026-12')).toBe(true);
    expect(isValidBillingMonth('2026-13')).toBe(false);
  });

  it('moves across year boundaries', () => {
    expect(addMonthsToBillingMonth('2026-01', -1)).toBe('2025-12');
    expect(addMonthsToBillingMonth('2026-12', 1)).toBe('2027-01');
    expect(currentBillingMonth(new Date(2026, 11, 19))).toBe('2026-12');
  });

  it('computes the billing month in the PG timezone', () => {
    expect(monthInTimezone(new Date('2026-12-31T20:00:00.000Z'), 'Asia/Kolkata')).toBe('2027-01');
    expect(monthInTimezone(new Date('2026-12-31T20:00:00.000Z'), 'UTC')).toBe('2026-12');
  });

  it('builds due dates and labels', () => {
    expect(dueDateForBillingMonth('2026-12', 5)).toBe('2026-12-05');
    expect(dueDateForBillingMonth('2026-12', 31)).toBe('2026-12-28');
    expect(formatBillingMonth('2026-12')).toContain('2026');
  });
});

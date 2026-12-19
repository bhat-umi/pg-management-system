import { BILLING_LIMITS } from '../constants/billing';

export function isValidDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isValidBillingMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function currentBillingMonth(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function currentDateOnly(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function monthInTimezone(date: Date, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    if (year && month) {
      return `${year}-${month}`;
    }
  } catch {
    // Fall back to UTC when the stored timezone is not valid.
  }
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function billingMonthOfDate(dateOnly: string): string {
  return dateOnly.slice(0, 7);
}

export function addMonthsToBillingMonth(month: string, delta: number): string {
  const [yearPart, monthPart] = month.split('-');
  const year = Number(yearPart);
  const monthNumber = Number(monthPart);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function dueDateForBillingMonth(month: string, dueDay: number): string {
  const safeDay = Math.min(28, Math.max(1, Math.trunc(dueDay)));
  return `${month}-${String(safeDay).padStart(2, '0')}`;
}

export function formatBillingMonth(month: string): string {
  if (!isValidBillingMonth(month)) {
    return month;
  }
  const [yearPart, monthPart] = month.split('-');
  const date = new Date(Date.UTC(Number(yearPart), Number(monthPart) - 1, 1));
  return date.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value || !isValidDateOnly(value)) {
    return '—';
  }
  const [yearPart, monthPart, dayPart] = value.split('-');
  const date = new Date(Date.UTC(Number(yearPart), Number(monthPart) - 1, Number(dayPart)));
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function receiptNumberForMonth(month: string, sequence: number): string {
  const compact = month.replace('-', '');
  const safeSequence = Math.min(BILLING_LIMITS.maxReceiptSequence, Math.max(1, sequence));
  return `R-${compact}-${String(safeSequence).padStart(6, '0')}`;
}

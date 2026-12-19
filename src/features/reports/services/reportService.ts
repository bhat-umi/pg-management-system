import type { ExpenseDetails } from '@shared/types/expenses';
import type { PaymentRecord, RentBillDetails } from '@shared/types/billing';
import type { PgDetails } from '@shared/types/pg';
import { formatBillingMonth } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

export interface MonthlyReport {
  month: string;
  monthLabel: string;
  pgName: string;
  totalRooms: number;
  totalBeds: number;
  occupiedBeds: number;
  occupancyPercent: number;
  activeTenants: number;
  billedPaise: number;
  collectedPaise: number;
  duePaise: number;
  expensesPaise: number;
  netPaise: number;
  openComplaints: number;
}

export function buildMonthlyReport(input: {
  pg: PgDetails;
  bills: RentBillDetails[];
  payments: PaymentRecord[];
  expenses: ExpenseDetails[];
  month: string;
}): MonthlyReport {
  const liveBills = input.bills.filter((bill) => bill.status !== 'void');
  const billedPaise = liveBills.reduce((sum, bill) => sum + bill.amountDuePaise, 0);
  const paidPaise = liveBills.reduce((sum, bill) => sum + bill.amountPaidPaise, 0);
  const duePaise = liveBills.reduce((sum, bill) => sum + Math.max(0, bill.balancePaise), 0);
  const collectedPaise = input.payments
    .filter(
      (record) =>
        record.payment.kind === 'payment' &&
        record.payment.status === 'completed' &&
        record.payment.method !== 'deposit_adjustment' &&
        record.payment.collectedMonth === input.month,
    )
    .reduce((sum, record) => sum + record.payment.amountPaise, 0);
  const expensesPaise = input.expenses
    .filter((expense) => expense.status === 'active')
    .reduce((sum, expense) => sum + expense.amountPaise, 0);
  const totalBeds = input.pg.counts.totalBeds;
  const occupiedBeds = input.pg.counts.occupiedBeds;
  const occupancyPercent =
    totalBeds > 0 ? Math.min(100, Math.round((occupiedBeds / totalBeds) * 100)) : 0;

  return {
    month: input.month,
    monthLabel: formatBillingMonth(input.month),
    pgName: input.pg.name,
    totalRooms: input.pg.counts.totalRooms,
    totalBeds,
    occupiedBeds,
    occupancyPercent,
    activeTenants: input.pg.counts.activeTenants,
    billedPaise,
    collectedPaise,
    duePaise: paidPaise > 0 ? duePaise : duePaise,
    expensesPaise,
    netPaise: collectedPaise - expensesPaise,
    openComplaints: input.pg.counts.openComplaints,
  };
}

export function rowsToCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const escape = (value: string | number) => {
    const text = String(value ?? '');
    if (/[",\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  return [headers.map(escape).join(','), ...rows.map((row) => row.map(escape).join(','))].join(
    '\n',
  );
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function money(value: number): string {
  return formatPaise(value);
}

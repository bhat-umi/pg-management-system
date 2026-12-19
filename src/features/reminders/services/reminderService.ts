import type { RentBillDetails } from '@shared/types/billing';
import { formatBillingMonth } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

export function buildReminderMessage(input: {
  pgName: string;
  tenantName: string;
  billingMonth: string;
  amountPaise: number;
}): string {
  const month = formatBillingMonth(input.billingMonth);
  const amount = formatPaise(input.amountPaise);
  return `Hello ${input.tenantName}, this is a friendly reminder from ${input.pgName}. Your rent for ${month} is due: ${amount}. Please pay at your convenience. Thank you.`;
}

export function whatsappShareUrl(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function dueBillsByTenant(bills: RentBillDetails[]): RentBillDetails[] {
  return bills
    .filter((bill) => bill.status === 'unpaid' || bill.status === 'partial')
    .filter((bill) => bill.balancePaise > 0)
    .sort((left, right) => right.balancePaise - left.balancePaise);
}

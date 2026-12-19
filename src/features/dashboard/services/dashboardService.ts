import type { DashboardSummary, PaymentRecord, RentBillDetails } from '@shared/types/billing';
import type { PgDetails } from '@shared/types/pg';

export function buildDashboardSummary(
  pg: PgDetails,
  bills: RentBillDetails[],
  payments: PaymentRecord[],
  month: string,
): DashboardSummary {
  const liveBills = bills.filter((bill) => bill.status !== 'void');
  const billedPaise = liveBills.reduce((sum, bill) => sum + bill.amountDuePaise, 0);
  const paidPaise = liveBills.reduce((sum, bill) => sum + bill.amountPaidPaise, 0);
  const duePaise = liveBills.reduce((sum, bill) => sum + Math.max(0, bill.balancePaise), 0);
  const collectedPaise = payments
    .filter(
      (record) =>
        record.payment.kind === 'payment' &&
        record.payment.status === 'completed' &&
        record.payment.method !== 'deposit_adjustment' &&
        record.payment.collectedMonth === month,
    )
    .reduce((sum, record) => sum + record.payment.amountPaise, 0);

  const totalBeds = pg.counts.totalBeds;
  const occupiedBeds = pg.counts.occupiedBeds;
  const occupancyPercent =
    totalBeds > 0 ? Math.min(100, Math.round((occupiedBeds / totalBeds) * 100)) : 0;

  return {
    month,
    totalFloors: pg.counts.totalFloors,
    totalRooms: pg.counts.totalRooms,
    totalBeds,
    occupiedBeds,
    vacantBeds: pg.counts.vacantBeds,
    activeTenants: pg.counts.activeTenants,
    openComplaints: pg.counts.openComplaints,
    billedPaise,
    paidPaise,
    duePaise,
    collectedPaise,
    occupancyPercent,
  };
}

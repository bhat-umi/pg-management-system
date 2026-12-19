import { describe, expect, it } from 'vitest';

import { makeBill, makePayment, makePgDetails, makeReceipt } from '@/test/fixtures';

import { buildDashboardSummary } from './dashboardService';

describe('buildDashboardSummary', () => {
  it('sums bills, due amounts, and month collections from source reads', () => {
    const pg = makePgDetails({
      counts: {
        totalFloors: 2,
        totalRooms: 6,
        totalBeds: 14,
        occupiedBeds: 10,
        vacantBeds: 4,
        activeTenants: 10,
        tenantsWithDues: 3,
        outstandingRentPaise: 450_000,
        openComplaints: 2,
      },
    });
    const bills = [
      makeBill({
        id: 'b1',
        amountDuePaise: 750_000,
        amountPaidPaise: 750_000,
        balancePaise: 0,
        status: 'paid',
      }),
      makeBill({
        id: 'b2',
        amountDuePaise: 750_000,
        amountPaidPaise: 300_000,
        balancePaise: 450_000,
        status: 'partial',
      }),
      makeBill({
        id: 'b3',
        amountDuePaise: 500_000,
        amountPaidPaise: 0,
        balancePaise: 500_000,
        status: 'unpaid',
      }),
      makeBill({
        id: 'b4',
        amountDuePaise: 500_000,
        amountPaidPaise: 0,
        balancePaise: 500_000,
        status: 'void',
      }),
    ];

    const summary = buildDashboardSummary(
      pg,
      bills,
      [
        {
          payment: makePayment({
            id: 'p1',
            amountPaise: 750_000,
            method: 'upi',
            collectedMonth: '2026-12',
          }),
          receipt: makeReceipt(),
        },
        {
          payment: makePayment({
            id: 'p2',
            amountPaise: 300_000,
            method: 'cash',
            collectedMonth: '2026-12',
          }),
          receipt: makeReceipt(),
        },
        {
          payment: makePayment({
            id: 'p3',
            amountPaise: 350_000,
            method: 'deposit_adjustment',
            collectedMonth: '2026-12',
          }),
          receipt: makeReceipt(),
        },
        {
          payment: makePayment({
            id: 'p4',
            amountPaise: 100_000,
            method: 'cash',
            collectedMonth: '2026-11',
          }),
          receipt: makeReceipt(),
        },
      ],
      '2026-12',
    );

    expect(summary).toEqual({
      month: '2026-12',
      totalFloors: 2,
      totalRooms: 6,
      totalBeds: 14,
      occupiedBeds: 10,
      vacantBeds: 4,
      activeTenants: 10,
      openComplaints: 2,
      billedPaise: 2_000_000,
      paidPaise: 1_050_000,
      duePaise: 950_000,
      collectedPaise: 1_050_000,
      occupancyPercent: 71,
    });
  });

  it('handles a PG with no beds', () => {
    const pg = makePgDetails();
    const summary = buildDashboardSummary(pg, [], [], '2026-12');
    expect(summary.occupancyPercent).toBe(0);
    expect(summary.billedPaise).toBe(0);
  });
});

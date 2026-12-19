import { describe, expect, it } from 'vitest';

import { createDemoSeed } from './seed';
import { DEMO_LOGINS } from './mode';

describe('demo seed data', () => {
  const db = createDemoSeed(new Date(2026, 11, 19, 12, 0, 0));

  it('has demo owner and admin accounts that skip the password gate', () => {
    const owner = db.users.find((user) => user.uid === DEMO_LOGINS.owner.uid);
    const admin = db.users.find((user) => user.uid === DEMO_LOGINS.admin.uid);
    expect(owner).toMatchObject({
      email: DEMO_LOGINS.owner.email,
      role: 'pg_owner',
      status: 'active',
      mustChangePassword: false,
    });
    expect(admin).toMatchObject({
      email: DEMO_LOGINS.admin.email,
      role: 'super_admin',
      status: 'active',
      mustChangePassword: false,
    });
    expect(owner?.pgIds).toEqual(expect.arrayContaining(['pg-sunrise', 'pg-lakeview']));
  });

  it('seeds at least two PGs with floors, rooms, beds, and empty beds', () => {
    expect(db.pgs.length).toBeGreaterThanOrEqual(2);
    for (const pg of db.pgs) {
      const pgFloors = db.floors.filter((floor) => floor.pgId === pg.id);
      const pgRooms = db.rooms.filter((room) => room.pgId === pg.id);
      const pgBeds = db.beds.filter((bed) => bed.pgId === pg.id);
      expect(pgFloors.length).toBeGreaterThanOrEqual(2);
      expect(pgRooms.length).toBeGreaterThan(0);
      expect(pgBeds.length).toBeGreaterThan(0);
      expect(pgBeds.some((bed) => bed.status === 'vacant')).toBe(true);
      expect(pgBeds.some((bed) => bed.status === 'occupied')).toBe(true);
    }
  });

  it('seeds 15 to 20 tenants with several months of bills and part payments', () => {
    expect(db.tenants.length).toBeGreaterThanOrEqual(15);
    expect(db.tenants.length).toBeLessThanOrEqual(20);
    expect(new Set(db.bills.map((bill) => bill.billingMonth)).size).toBeGreaterThanOrEqual(3);
    expect(db.bills.some((bill) => bill.status === 'partial')).toBe(true);
    expect(db.bills.some((bill) => bill.status === 'paid')).toBe(true);
    expect(db.bills.some((bill) => bill.status === 'unpaid')).toBe(true);
    expect(db.bills.some((bill) => bill.adjustments.length > 0)).toBe(true);
    expect(db.payments.length).toBeGreaterThan(0);
    expect(db.receipts.length).toBe(db.payments.length);
    expect(db.payments.some((payment) => payment.receiptId !== null)).toBe(true);
  });

  it('keeps PG counts in line with seeded tenants and beds', () => {
    for (const pg of db.pgs) {
      const active = db.tenants.filter(
        (tenant) => tenant.pgId === pg.id && tenant.status === 'active',
      );
      const beds = db.beds.filter((bed) => bed.pgId === pg.id);
      const occupied = beds.filter((bed) => bed.status === 'occupied');
      const withDues = active.filter((tenant) => tenant.hasDues);
      expect(pg.counts.totalBeds).toBe(beds.length);
      expect(pg.counts.vacantBeds).toBe(beds.length - occupied.length);
      expect(pg.counts.occupiedBeds).toBe(occupied.length);
      expect(pg.counts.activeTenants).toBe(active.length);
      expect(pg.counts.tenantsWithDues).toBe(withDues.length);
      expect(pg.counts.totalRooms).toBe(db.rooms.filter((room) => room.pgId === pg.id).length);
    }
  });

  it('seeds expenses, complaints, and one notice', () => {
    expect(db.expenses.length).toBeGreaterThanOrEqual(3);
    expect(db.complaints.length).toBeGreaterThanOrEqual(2);
    expect(db.notices.length).toBeGreaterThanOrEqual(1);
    expect(db.notices[0]?.status).toBe('published');
    expect(db.checkouts).toEqual([]);
  });
});

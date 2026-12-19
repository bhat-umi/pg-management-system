import { ERROR_CODES } from '@shared/constants/errors';
import type {
  AdjustRentBillResult,
  BillAdjustment,
  CheckoutDetails,
  CheckoutTenantResult,
  CreateTenantResult,
  EnsureRentBillsResult,
  RentBillDetails,
  TenantDetails,
  UpdateTenantResult,
} from '@shared/types/billing';
import { deriveBillStatus } from '@shared/utils/billing';
import { dueDateForBillingMonth, monthInTimezone } from '@shared/utils/date';

import { AppError } from '@/lib/errors/app-error';
import { addDemoPayment } from '@/lib/demo/billing';
import { getDemoDb, newDemoId, updateDemoDb } from '@/lib/demo/store';
import type { DemoDb } from '@/lib/demo/types';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  AdjustRentBillCommand,
  CheckoutTenantCommand,
  CreateTenantCommand,
  EnsureRentBillsCommand,
  TenantRepository,
  UpdateTenantCommand,
} from './tenantRepository.interface';

function findTenantIn(db: DemoDb, pgId: string, tenantId: string): TenantDetails {
  const tenant = db.tenants.find((item) => item.pgId === pgId && item.id === tenantId);
  if (!tenant) {
    throw new AppError(ERROR_CODES.TENANT_NOT_FOUND, 'This tenant no longer exists.');
  }
  return tenant;
}

export const demoTenantRepository: TenantRepository = {
  async listActiveTenants(pgId) {
    return clone(
      getDemoDb().tenants.filter((item) => item.pgId === pgId && item.status === 'active'),
    );
  },

  async getTenant(pgId, tenantId) {
    return clone(findTenantIn(getDemoDb(), pgId, tenantId));
  },

  async createTenant(input: CreateTenantCommand): Promise<CreateTenantResult> {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const bed = db.beds.find((item) => item.pgId === input.pgId && item.id === input.bedId);
      if (!bed || bed.status !== 'vacant' || bed.currentTenantId !== null) {
        throw new AppError(
          ERROR_CODES.BED_NOT_AVAILABLE,
          'This bed is no longer vacant. Choose another bed.',
          { fieldErrors: { bedId: 'This bed is no longer vacant. Choose another bed.' } },
        );
      }
      const room = db.rooms.find((item) => item.pgId === input.pgId && item.id === bed.roomId);
      const floor = db.floors.find((item) => item.pgId === input.pgId && item.id === bed.floorId);
      if (!room || !floor || room.rentPerBedPaise <= 0) {
        throw new AppError(ERROR_CODES.FLOOR_NOT_FOUND, 'The room for this bed is not valid.');
      }

      const now = nowIso();
      const billingMonth = monthInTimezone(new Date(), pg.settings.timezone);
      const baseRent = room.rentPerBedPaise;
      const tenantId = newDemoId('tenant');
      const billId = `${tenantId}_${billingMonth}`;
      const tenant: TenantDetails = {
        id: tenantId,
        pgId: input.pgId,
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        emergencyContact: input.emergencyContact,
        photoPath: null,
        joiningDate: input.joiningDate,
        depositReceivedPaise: input.depositReceivedPaise,
        status: 'active',
        currentAssignment: {
          floorId: bed.floorId,
          floorNumber: bed.floorNumber,
          roomId: bed.roomId,
          roomNumber: bed.roomNumber,
          bedId: bed.id,
          bedLabel: bed.label,
        },
        outstandingPaise: baseRent,
        hasDues: true,
        lastPayment: null,
        checkedOutAt: null,
        lastCheckoutId: null,
        createdAt: now,
        updatedAt: now,
        createdBy: 'demo-owner',
      };
      const bill: RentBillDetails = {
        id: billId,
        pgId: input.pgId,
        tenantId,
        tenantName: input.fullName,
        floorId: bed.floorId,
        floorNumber: bed.floorNumber,
        roomId: room.id,
        roomNumber: room.roomNumber,
        bedId: bed.id,
        bedLabel: bed.label,
        billingMonth,
        dueDate: dueDateForBillingMonth(billingMonth, pg.settings.rentDueDay),
        baseRentPaise: baseRent,
        adjustments: [],
        amountDuePaise: baseRent,
        amountPaidPaise: 0,
        balancePaise: baseRent,
        status: 'unpaid',
        lastPaymentAt: null,
        paidAt: null,
        reminderCount: 0,
        lastReminderAt: null,
        lastReminderChannel: null,
        generatedBy: 'demo-owner',
        createdAt: now,
        updatedAt: now,
      };

      db.tenants.push(tenant);
      db.bills.push(bill);
      bed.status = 'occupied';
      bed.currentTenantId = tenantId;
      bed.currentTenantName = input.fullName;
      room.occupiedBeds += 1;
      room.vacantBeds = Math.max(0, room.vacantBeds - 1);
      room.updatedAt = now;
      floor.occupiedBeds += 1;
      floor.vacantBeds = Math.max(0, floor.vacantBeds - 1);
      pg.counts.occupiedBeds += 1;
      pg.counts.vacantBeds = Math.max(0, pg.counts.vacantBeds - 1);
      pg.counts.activeTenants += 1;
      pg.counts.tenantsWithDues += 1;
      pg.counts.outstandingRentPaise += baseRent;
      pg.updatedAt = now;

      return { tenant: clone(tenant), bill: clone(bill) };
    });
  },

  async updateTenant(input: UpdateTenantCommand): Promise<UpdateTenantResult> {
    return updateDemoDb((db) => {
      const tenant = findTenantIn(db, input.pgId, input.tenantId);
      const nameChanged = tenant.fullName !== input.fullName;
      tenant.fullName = input.fullName;
      tenant.phone = input.phone;
      tenant.email = input.email;
      tenant.emergencyContact = input.emergencyContact;
      tenant.depositReceivedPaise = input.depositReceivedPaise;
      tenant.updatedAt = nowIso();
      if (nameChanged) {
        const bed = db.beds.find((item) => item.id === tenant.currentAssignment?.bedId);
        if (bed) {
          bed.currentTenantName = input.fullName;
        }
        for (const bill of db.bills.filter((item) => item.tenantId === tenant.id)) {
          if (bill.status === 'unpaid' || bill.status === 'partial') {
            bill.tenantName = input.fullName;
            bill.updatedAt = nowIso();
          }
        }
      }
      return { tenant: clone(tenant) };
    });
  },

  async checkoutTenant(input: CheckoutTenantCommand): Promise<CheckoutTenantResult> {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const tenant = findTenantIn(db, input.pgId, input.tenantId);
      if (tenant.status !== 'active' || !tenant.currentAssignment) {
        throw new AppError(ERROR_CODES.TENANT_NOT_ACTIVE, 'This tenant is already checked out.');
      }
      const assignment = tenant.currentAssignment;
      const bed = db.beds.find((item) => item.pgId === input.pgId && item.id === assignment.bedId);
      const room = db.rooms.find(
        (item) => item.pgId === input.pgId && item.id === assignment.roomId,
      );
      const floor = db.floors.find(
        (item) => item.pgId === input.pgId && item.id === assignment.floorId,
      );
      if (!bed || !room || !floor) {
        throw new AppError(
          ERROR_CODES.CHECKOUT_INVALID,
          'The tenant bed, room, or floor is missing.',
        );
      }

      const openBills = db.bills
        .filter(
          (bill) =>
            bill.pgId === input.pgId &&
            bill.tenantId === input.tenantId &&
            (bill.status === 'unpaid' || bill.status === 'partial') &&
            bill.balancePaise > 0,
        )
        .sort((left, right) => left.billingMonth.localeCompare(right.billingMonth));
      const outstandingRent = openBills.reduce((sum, bill) => sum + bill.balancePaise, 0);
      const depositHeld = tenant.depositReceivedPaise;
      const deductionsTotal = input.deductions.reduce((sum, item) => sum + item.amountPaise, 0);
      const refundable = depositHeld - input.rentPaidFromDepositPaise - deductionsTotal;

      if (
        input.rentPaidFromDepositPaise > depositHeld ||
        input.rentPaidFromDepositPaise > outstandingRent
      ) {
        throw new AppError(
          ERROR_CODES.CHECKOUT_INVALID,
          'Deposit used for rent cannot be more than the deposit held or the unpaid rent.',
          {
            fieldErrors: {
              rentPaidFromDepositRupees: 'Enter an amount within the deposit and unpaid rent.',
            },
          },
        );
      }
      if (refundable < 0) {
        throw new AppError(
          ERROR_CODES.CHECKOUT_INVALID,
          'Deductions and rent used cannot be more than the deposit held.',
          {
            fieldErrors: {
              deductionRupees: 'Deductions and rent used cannot be more than the deposit held.',
            },
          },
        );
      }
      if (refundable > 0 && !input.refundMethod) {
        throw new AppError(ERROR_CODES.CHECKOUT_INVALID, 'Choose how the refund is paid.');
      }

      const now = nowIso();
      const collectedMonth = monthInTimezone(new Date(), pg.settings.timezone);
      const oldOutstanding = tenant.outstandingPaise;
      const paymentIds: string[] = [];
      let remaining = input.rentPaidFromDepositPaise;
      for (const bill of openBills) {
        if (remaining <= 0) break;
        const allocation = Math.min(remaining, bill.balancePaise);
        if (allocation <= 0) continue;
        const { payment } = addDemoPayment({
          db,
          pgId: input.pgId,
          bill,
          tenant,
          amountPaise: allocation,
          method: 'deposit_adjustment',
          collectedMonth,
          paidAt: now,
          referenceNo: null,
          notes: 'Rent settled from deposit at checkout.',
          recordedBy: 'demo-owner',
        });
        paymentIds.push(payment.id);
        remaining -= allocation;
      }

      const newOutstanding = Math.max(0, oldOutstanding - input.rentPaidFromDepositPaise);
      tenant.outstandingPaise = newOutstanding;
      tenant.hasDues = newOutstanding > 0;
      tenant.status = 'checked_out';
      tenant.currentAssignment = null;
      tenant.checkedOutAt = now;
      tenant.updatedAt = now;
      const checkoutId = newDemoId('checkout');
      tenant.lastCheckoutId = checkoutId;

      bed.status = 'vacant';
      bed.currentTenantId = null;
      bed.currentTenantName = null;
      room.occupiedBeds = Math.max(0, room.occupiedBeds - 1);
      room.vacantBeds += 1;
      room.updatedAt = now;
      floor.occupiedBeds = Math.max(0, floor.occupiedBeds - 1);
      floor.vacantBeds += 1;
      pg.counts.occupiedBeds = Math.max(0, pg.counts.occupiedBeds - 1);
      pg.counts.vacantBeds += 1;
      pg.counts.activeTenants = Math.max(0, pg.counts.activeTenants - 1);
      if (oldOutstanding > 0 && newOutstanding <= 0) {
        pg.counts.tenantsWithDues = Math.max(0, pg.counts.tenantsWithDues - 1);
      }
      pg.counts.outstandingRentPaise = Math.max(
        0,
        pg.counts.outstandingRentPaise - input.rentPaidFromDepositPaise,
      );
      pg.updatedAt = now;

      const checkout: CheckoutDetails = {
        id: checkoutId,
        pgId: input.pgId,
        tenantId: input.tenantId,
        tenantName: tenant.fullName,
        assignment: clone(assignment),
        joiningDate: tenant.joiningDate,
        checkoutDate: input.checkoutDate,
        depositHeldPaise: depositHeld,
        outstandingRentPaise: outstandingRent,
        rentPaidFromDepositPaise: input.rentPaidFromDepositPaise,
        paymentIds,
        deductions: clone(input.deductions),
        deductionsTotalPaise: deductionsTotal,
        refundablePaise: refundable,
        refundMethod: refundable > 0 ? input.refundMethod : null,
        refundReference: input.refundReference,
        status: 'completed',
        completedAt: now,
        completedBy: 'demo-owner',
        createdAt: now,
        updatedAt: now,
        createdBy: 'demo-owner',
      };
      db.checkouts.push(checkout);
      return { tenant: clone(tenant), checkout: clone(checkout) };
    });
  },

  async listBillsForMonth(pgId, billingMonth) {
    return clone(
      getDemoDb().bills.filter((bill) => bill.pgId === pgId && bill.billingMonth === billingMonth),
    );
  },

  async listBillsForTenant(pgId, tenantId) {
    return clone(
      getDemoDb().bills.filter((bill) => bill.pgId === pgId && bill.tenantId === tenantId),
    );
  },

  async listOpenBills(pgId) {
    return clone(
      getDemoDb().bills.filter(
        (bill) =>
          bill.pgId === pgId &&
          (bill.status === 'unpaid' || bill.status === 'partial') &&
          bill.balancePaise > 0,
      ),
    );
  },

  async ensureRentBills(input: EnsureRentBillsCommand): Promise<EnsureRentBillsResult> {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const created: RentBillDetails[] = [];
      const now = nowIso();
      for (const tenant of db.tenants.filter(
        (item) => item.pgId === input.pgId && item.status === 'active',
      )) {
        if (
          db.bills.some(
            (bill) => bill.tenantId === tenant.id && bill.billingMonth === input.billingMonth,
          )
        ) {
          continue;
        }
        const assignment = tenant.currentAssignment;
        const room = assignment
          ? db.rooms.find((item) => item.pgId === input.pgId && item.id === assignment.roomId)
          : undefined;
        if (!assignment || !room) {
          throw new AppError(
            ERROR_CODES.ROOM_NOT_FOUND,
            'A tenant room is missing. Repair the room before generating bills.',
          );
        }
        const baseRent = room.rentPerBedPaise;
        const bill: RentBillDetails = {
          id: `${tenant.id}_${input.billingMonth}`,
          pgId: input.pgId,
          tenantId: tenant.id,
          tenantName: tenant.fullName,
          floorId: assignment.floorId,
          floorNumber: assignment.floorNumber,
          roomId: assignment.roomId,
          roomNumber: assignment.roomNumber,
          bedId: assignment.bedId,
          bedLabel: assignment.bedLabel,
          billingMonth: input.billingMonth,
          dueDate: dueDateForBillingMonth(input.billingMonth, pg.settings.rentDueDay),
          baseRentPaise: baseRent,
          adjustments: [],
          amountDuePaise: baseRent,
          amountPaidPaise: 0,
          balancePaise: baseRent,
          status: 'unpaid',
          lastPaymentAt: null,
          paidAt: null,
          reminderCount: 0,
          lastReminderAt: null,
          lastReminderChannel: null,
          generatedBy: 'demo-owner',
          createdAt: now,
          updatedAt: now,
        };
        const hadDues = tenant.hasDues;
        db.bills.push(bill);
        tenant.outstandingPaise += baseRent;
        tenant.hasDues = true;
        pg.counts.outstandingRentPaise += baseRent;
        if (!hadDues) {
          pg.counts.tenantsWithDues += 1;
        }
        created.push(bill);
      }
      if (created.length > 0) {
        pg.updatedAt = now;
      }
      return { created: created.length, bills: clone(created) };
    });
  },

  async adjustRentBill(input: AdjustRentBillCommand): Promise<AdjustRentBillResult> {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      const bill = db.bills.find((item) => item.pgId === input.pgId && item.id === input.billId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      if (!bill) {
        throw new AppError(ERROR_CODES.BILL_NOT_FOUND, 'This bill no longer exists.');
      }
      if (bill.status === 'void') {
        throw new AppError(ERROR_CODES.BILL_NOT_PAYABLE, 'A void bill cannot be adjusted.');
      }
      const tenant = findTenantIn(db, input.pgId, bill.tenantId);
      const adjustmentSum = bill.adjustments.reduce((sum, item) => sum + item.amountPaise, 0);
      const oldPaid = bill.amountPaidPaise;
      const oldBalance = bill.balancePaise;
      const newDue = bill.baseRentPaise + adjustmentSum + input.amountPaise;
      if (newDue < 0 || newDue < oldPaid) {
        throw new AppError(
          ERROR_CODES.ADJUSTMENT_INVALID,
          'The adjustment would make the bill less than the amount already paid.',
          {
            fieldErrors: {
              amountRupees: 'The adjustment would make the bill less than the amount already paid.',
            },
          },
        );
      }
      const newBalance = newDue - oldPaid;
      const now = nowIso();
      const adjustment: BillAdjustment = {
        id: newDemoId('adj'),
        label: input.label,
        amountPaise: input.amountPaise,
        reason: input.reason,
        createdAt: now,
        createdBy: 'demo-owner',
      };
      bill.adjustments = [...bill.adjustments, adjustment];
      bill.amountDuePaise = newDue;
      bill.balancePaise = newBalance;
      bill.status = deriveBillStatus(newDue, oldPaid, false);
      bill.paidAt = newBalance === 0 && oldPaid > 0 ? (bill.paidAt ?? now) : null;
      bill.updatedAt = now;

      const oldOutstanding = tenant.outstandingPaise;
      const newOutstanding = Math.max(0, oldOutstanding + (newBalance - oldBalance));
      tenant.outstandingPaise = newOutstanding;
      tenant.hasDues = newOutstanding > 0;
      tenant.updatedAt = now;

      const duesDelta =
        oldOutstanding <= 0 && newOutstanding > 0
          ? 1
          : oldOutstanding > 0 && newOutstanding <= 0
            ? -1
            : 0;
      pg.counts.outstandingRentPaise = Math.max(
        0,
        pg.counts.outstandingRentPaise + (newBalance - oldBalance),
      );
      pg.counts.tenantsWithDues = Math.max(0, pg.counts.tenantsWithDues + duesDelta);
      pg.updatedAt = now;
      return { bill: clone(bill) };
    });
  },
};

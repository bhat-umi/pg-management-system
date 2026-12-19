import { DEFAULT_PG_SETTINGS_INPUT } from '@shared/schemas/pg';
import type { UserProfile } from '@shared/types/auth';
import type {
  BillAdjustment,
  PaymentDetails,
  ReceiptDetails,
  RentBillDetails,
  TenantDetails,
} from '@shared/types/billing';
import type { BedDetails, FloorDetails, PgDetails, RoomDetails } from '@shared/types/pg';
import {
  bedIdFor,
  bedLabel,
  floorIdFor,
  floorLabel,
  normalizeRoomNumberKey,
} from '@shared/utils/pg';
import { deriveBillStatus, receiptCounterName } from '@shared/utils/billing';
import {
  addMonthsToBillingMonth,
  currentBillingMonth,
  dueDateForBillingMonth,
  receiptNumberForMonth,
} from '@shared/utils/date';

import type { DemoComplaint, DemoDb, DemoExpense, DemoNotice } from './types';
import { DEMO_LOGINS } from './mode';

const OWNER_UID = DEMO_LOGINS.owner.uid;

interface RoomPlan {
  floorNumber: number;
  roomNumber: string;
  roomType: number;
  rentPaise: number;
}

interface PgPlan {
  id: string;
  slug: string;
  name: string;
  address: PgDetails['address'];
  contactNumber: string;
  rooms: RoomPlan[];
}

const PG_PLANS: PgPlan[] = [
  {
    id: 'pg-sunrise',
    slug: 'sunrise',
    name: 'Sunrise PG',
    address: {
      line1: '14, 3rd Cross, Indiranagar',
      line2: 'Near Metro Station',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
      country: 'India',
    },
    contactNumber: '+919876500001',
    rooms: [
      { floorNumber: 0, roomNumber: '101', roomType: 2, rentPaise: 750_000 },
      { floorNumber: 0, roomNumber: '102', roomType: 2, rentPaise: 750_000 },
      { floorNumber: 0, roomNumber: '103', roomType: 3, rentPaise: 600_000 },
      { floorNumber: 1, roomNumber: '201', roomType: 2, rentPaise: 800_000 },
      { floorNumber: 1, roomNumber: '202', roomType: 2, rentPaise: 800_000 },
      { floorNumber: 1, roomNumber: '203', roomType: 3, rentPaise: 650_000 },
    ],
  },
  {
    id: 'pg-lakeview',
    slug: 'lakeview',
    name: 'Lake View PG',
    address: {
      line1: '22, Lake Road, Koramangala 5th Block',
      line2: 'Opposite Lake Park',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560095',
      country: 'India',
    },
    contactNumber: '+919876500002',
    rooms: [
      { floorNumber: 0, roomNumber: 'G1', roomType: 2, rentPaise: 700_000 },
      { floorNumber: 0, roomNumber: 'G2', roomType: 2, rentPaise: 700_000 },
      { floorNumber: 0, roomNumber: 'G3', roomType: 1, rentPaise: 950_000 },
      { floorNumber: 1, roomNumber: 'F1', roomType: 2, rentPaise: 750_000 },
      { floorNumber: 1, roomNumber: 'F2', roomType: 2, rentPaise: 750_000 },
      { floorNumber: 1, roomNumber: 'F3', roomType: 2, rentPaise: 750_000 },
    ],
  },
];

const TENANT_NAMES = [
  [
    'Aarav Sharma',
    'Diya Patel',
    'Rohan Reddy',
    'Ananya Iyer',
    'Vikram Singh',
    'Sneha Nair',
    'Karan Mehta',
    'Priya Desai',
    'Arjun Rao',
    'Kavya Menon',
  ],
  [
    'Ishaan Gupta',
    'Meera Joshi',
    'Aditya Verma',
    'Pooja Hegde',
    'Rahul Das',
    'Nisha Kulkarni',
    'Siddharth Jain',
  ],
] as const;

function createUser(
  uid: string,
  email: string,
  displayName: string,
  role: UserProfile['role'],
  pgIds: string[],
): UserProfile {
  const createdAt = '2026-01-05T05:00:00.000Z';
  return {
    uid,
    email,
    displayName,
    phone: role === 'pg_owner' ? '+919876500010' : null,
    role,
    status: 'active',
    mustChangePassword: false,
    pgIds,
    createdAt,
    updatedAt: createdAt,
  };
}

export function createDemoSeed(now: Date = new Date()): DemoDb {
  const currentMonth = currentBillingMonth(now);
  const lastMonth = addMonthsToBillingMonth(currentMonth, -1);
  const twoMonthsAgo = addMonthsToBillingMonth(currentMonth, -2);
  const months = [twoMonthsAgo, lastMonth, currentMonth];
  const users: UserProfile[] = [
    createUser(
      DEMO_LOGINS.admin.uid,
      DEMO_LOGINS.admin.email,
      DEMO_LOGINS.admin.name,
      'super_admin',
      [],
    ),
    createUser(
      OWNER_UID,
      DEMO_LOGINS.owner.email,
      DEMO_LOGINS.owner.name,
      'pg_owner',
      PG_PLANS.map((pg) => pg.id),
    ),
    createUser('demo-owner-2', 'ravi.owner@demo.pgmanager.app', 'Ravi Kumar', 'pg_owner', []),
  ];

  const floors: FloorDetails[] = [];
  const rooms: RoomDetails[] = [];
  const beds: BedDetails[] = [];
  const tenants: TenantDetails[] = [];
  const bills: RentBillDetails[] = [];
  const payments: PaymentDetails[] = [];
  const receipts: ReceiptDetails[] = [];
  const counters: Record<string, number> = {};
  const pgs: PgDetails[] = [];
  let paymentSequence = 0;

  PG_PLANS.forEach((plan, pgIndex) => {
    const createdAt = '2026-01-10T05:00:00.000Z';
    const floorCount = 2;
    for (let floorNumber = 0; floorNumber < floorCount; floorNumber += 1) {
      floors.push({
        id: floorIdFor(floorNumber),
        pgId: plan.id,
        floorNumber,
        label: floorLabel(floorNumber),
        roomCount: 0,
        bedCount: 0,
        occupiedBeds: 0,
        vacantBeds: 0,
      });
    }

    const pgRooms: RoomDetails[] = [];
    for (const roomPlan of plan.rooms) {
      const roomId = `${plan.slug}-${roomPlan.roomNumber.toLowerCase()}`;
      const normalized = normalizeRoomNumberKey(roomPlan.roomNumber);
      pgRooms.push({
        id: roomId,
        pgId: plan.id,
        floorId: floorIdFor(roomPlan.floorNumber),
        floorNumber: roomPlan.floorNumber,
        roomNumber: roomPlan.roomNumber,
        roomNumberNormalized: normalized,
        roomType: roomPlan.roomType,
        rentPerBedPaise: roomPlan.rentPaise,
        bedCount: roomPlan.roomType,
        occupiedBeds: 0,
        vacantBeds: roomPlan.roomType,
        createdAt,
        updatedAt: createdAt,
      });
      for (let position = 1; position <= roomPlan.roomType; position += 1) {
        beds.push({
          id: bedIdFor(roomId, position),
          pgId: plan.id,
          floorId: floorIdFor(roomPlan.floorNumber),
          floorNumber: roomPlan.floorNumber,
          roomId,
          roomNumber: roomPlan.roomNumber,
          position,
          label: bedLabel(position),
          status: 'vacant',
          currentTenantId: null,
          currentTenantName: null,
        });
      }
    }
    rooms.push(...pgRooms);

    const pgCounts = {
      totalFloors: floorCount,
      totalRooms: pgRooms.length,
      totalBeds: pgRooms.reduce((sum, room) => sum + room.bedCount, 0),
      occupiedBeds: 0,
      vacantBeds: 0,
      activeTenants: 0,
      tenantsWithDues: 0,
      outstandingRentPaise: 0,
      openComplaints: 0,
    };

    pgs.push({
      id: plan.id,
      name: plan.name,
      ownerId: OWNER_UID,
      ownerName: DEMO_LOGINS.owner.name,
      ownerEmail: DEMO_LOGINS.owner.email,
      status: 'active',
      floorCount,
      createdAt,
      address: plan.address,
      contactNumber: plan.contactNumber,
      settings: {
        ...DEFAULT_PG_SETTINGS_INPUT,
        currency: 'INR',
        reminderDaysBefore: [...DEFAULT_PG_SETTINGS_INPUT.reminderDaysBefore],
      },
      counts: pgCounts,
      updatedAt: createdAt,
    });

    const pgBeds = beds.filter((bed) => bed.pgId === plan.id);
    const names = TENANT_NAMES[pgIndex] ?? [];
    names.forEach((fullName, tenantIndex) => {
      const bed = pgBeds[tenantIndex];
      const room = rooms.find((item) => item.id === bed?.roomId);
      if (!bed || !room) return;

      const tenantId = `${plan.slug}-t${tenantIndex + 1}`;
      const joinedCurrentMonth = tenantIndex < 2;
      const joinMonth = joinedCurrentMonth
        ? currentMonth
        : tenantIndex % 2 === 0
          ? lastMonth
          : twoMonthsAgo;
      const joiningDay = joinedCurrentMonth ? 1 : Math.min(20, 3 + tenantIndex);
      const joiningDate = `${joinMonth}-${String(joiningDay).padStart(2, '0')}`;
      const depositReceivedPaise = room.rentPerBedPaise * (tenantIndex % 3 === 0 ? 2 : 1);

      const tenant: TenantDetails = {
        id: tenantId,
        pgId: plan.id,
        fullName,
        phone: `+9198765${String(43210 + pgIndex * 20 + tenantIndex)}`,
        email:
          tenantIndex % 3 === 0
            ? `${fullName.split(' ')[0]?.toLowerCase()}${tenantIndex + 1}@example.com`
            : null,
        emergencyContact:
          tenantIndex % 2 === 0
            ? {
                name: `${fullName.split(' ')[0] ?? 'Family'} Contact`,
                phone: `+9198450${String(10000 + pgIndex * 20 + tenantIndex)}`,
                relation: 'Family',
              }
            : null,
        photoPath: null,
        joiningDate,
        depositReceivedPaise,
        status: 'active',
        currentAssignment: {
          floorId: bed.floorId,
          floorNumber: bed.floorNumber,
          roomId: bed.roomId,
          roomNumber: bed.roomNumber,
          bedId: bed.id,
          bedLabel: bed.label,
        },
        outstandingPaise: 0,
        hasDues: false,
        lastPayment: null,
        checkedOutAt: null,
        lastCheckoutId: null,
        createdAt: `${joiningDate}T06:00:00.000Z`,
        updatedAt: `${joiningDate}T06:00:00.000Z`,
        createdBy: OWNER_UID,
      };

      const applyPayment = (
        bill: RentBillDetails,
        amountPaise: number,
        method: PaymentDetails['method'],
        paidAt: string,
      ) => {
        paymentSequence += 1;
        const paymentId = `demo-pay-${String(paymentSequence).padStart(4, '0')}`;
        const collectedMonth = bill.billingMonth;
        const counterKey = `${plan.id}:${receiptCounterName(collectedMonth)}`;
        const sequence = (counters[counterKey] ?? 0) + 1;
        counters[counterKey] = sequence;
        const receiptNumber = receiptNumberForMonth(collectedMonth, sequence);
        const newPaid = bill.amountPaidPaise + amountPaise;
        const newBalance = bill.amountDuePaise - newPaid;
        const status = deriveBillStatus(bill.amountDuePaise, newPaid, false);

        bill.amountPaidPaise = newPaid;
        bill.balancePaise = newBalance;
        bill.status = status;
        bill.lastPaymentAt = paidAt;
        bill.paidAt = newBalance === 0 ? paidAt : null;
        bill.updatedAt = paidAt;

        tenant.outstandingPaise = Math.max(0, tenant.outstandingPaise - amountPaise);
        if (method !== 'deposit_adjustment') {
          tenant.lastPayment = {
            paymentId,
            paidAt,
            amountPaise,
            method,
            billingMonth: bill.billingMonth,
          };
        }

        payments.push({
          id: paymentId,
          pgId: plan.id,
          tenantId,
          tenantName: fullName,
          billId: bill.id,
          billingMonth: bill.billingMonth,
          kind: 'payment',
          amountPaise,
          method,
          paidAt,
          collectedMonth,
          referenceNo: method === 'upi' ? `UPI${String(900000 + paymentSequence)}` : null,
          notes: null,
          status: 'completed',
          reversalOfPaymentId: null,
          reversedByPaymentId: null,
          receiptId: paymentId,
          recordedBy: OWNER_UID,
          createdAt: paidAt,
          updatedAt: paidAt,
        });
        receipts.push({
          id: paymentId,
          pgId: plan.id,
          paymentId,
          kind: 'receipt',
          receiptNumber,
          tenantId,
          tenantName: fullName,
          billingMonth: bill.billingMonth,
          amountPaise,
          status: 'generated',
          storagePath: null,
          fileName: `${receiptNumber}.pdf`,
          error: null,
          generatedAt: paidAt,
          createdAt: paidAt,
          updatedAt: paidAt,
          createdBy: OWNER_UID,
        });
      };

      months.forEach((month, monthIndex) => {
        if (month < joinMonth) return;
        const base = room.rentPerBedPaise;
        const billId = `${tenantId}_${month}`;
        const bill: RentBillDetails = {
          id: billId,
          pgId: plan.id,
          tenantId,
          tenantName: fullName,
          floorId: bed.floorId,
          floorNumber: bed.floorNumber,
          roomId: bed.roomId,
          roomNumber: bed.roomNumber,
          bedId: bed.id,
          bedLabel: bed.label,
          billingMonth: month,
          dueDate: dueDateForBillingMonth(month, 5),
          baseRentPaise: base,
          adjustments: [] as BillAdjustment[],
          amountDuePaise: base,
          amountPaidPaise: 0,
          balancePaise: base,
          status: 'unpaid',
          lastPaymentAt: null,
          paidAt: null,
          reminderCount: 0,
          lastReminderAt: null,
          lastReminderChannel: null,
          generatedBy: OWNER_UID,
          createdAt: `${month}-01T06:00:00.000Z`,
          updatedAt: `${month}-01T06:00:00.000Z`,
        };
        tenant.outstandingPaise += base;
        bills.push(bill);

        const pattern = (tenantIndex * 2 + monthIndex + pgIndex) % 6;
        const isCurrent = month === currentMonth;
        const payDate = isCurrent
          ? now.toISOString()
          : `${month}-${String(Math.min(15, 4 + (tenantIndex % 6))).padStart(2, '0')}T10:00:00.000Z`;
        const method: PaymentDetails['method'] =
          tenantIndex % 3 === 0 ? 'upi' : tenantIndex % 3 === 1 ? 'cash' : 'bank_transfer';

        let kind: 'paid' | 'partial' | 'unpaid';
        if (isCurrent) {
          kind =
            pattern === 0 || pattern === 3
              ? 'paid'
              : pattern === 1 || pattern === 4
                ? 'partial'
                : 'unpaid';
        } else if (monthIndex === 0) {
          kind = pattern === 5 ? 'unpaid' : pattern === 4 ? 'partial' : 'paid';
        } else {
          kind = pattern === 3 ? 'partial' : pattern === 4 ? 'unpaid' : 'paid';
        }

        if (kind === 'paid') {
          applyPayment(bill, base, method, payDate);
        } else if (kind === 'partial') {
          const first = Math.round(base * 0.5);
          applyPayment(bill, first, method, payDate);
          if (monthIndex < 2 && tenantIndex % 2 === 0) {
            const second = Math.min(bill.balancePaise, Math.round(base * 0.25));
            if (second > 0) {
              applyPayment(bill, second, 'cash', payDate);
            }
          }
        }

        if (isCurrent && tenantIndex === 2) {
          const discount = -Math.min(base, 150_000);
          bill.adjustments.push({
            id: `adj-${billId}`,
            label: 'Partial month adjustment',
            amountPaise: discount,
            reason: 'Joined mid-month and agreed a prorated adjustment.',
            createdAt: `${month}-05T06:00:00.000Z`,
            createdBy: OWNER_UID,
          });
          bill.amountDuePaise = base + discount;
          bill.balancePaise = bill.amountDuePaise - bill.amountPaidPaise;
          bill.status = deriveBillStatus(bill.amountDuePaise, bill.amountPaidPaise, false);
          tenant.outstandingPaise = Math.max(0, tenant.outstandingPaise + discount);
        }
      });

      tenant.hasDues = tenant.outstandingPaise > 0;
      tenants.push(tenant);

      bed.status = 'occupied';
      bed.currentTenantId = tenantId;
      bed.currentTenantName = fullName;
      room.occupiedBeds += 1;
      room.vacantBeds = Math.max(0, room.bedCount - room.occupiedBeds);
    });

    const pgFloors = floors.filter((floor) => floor.pgId === plan.id);
    for (const floor of pgFloors) {
      const floorRooms = rooms.filter((room) => room.pgId === plan.id && room.floorId === floor.id);
      floor.roomCount = floorRooms.length;
      floor.bedCount = floorRooms.reduce((sum, room) => sum + room.bedCount, 0);
      floor.occupiedBeds = floorRooms.reduce((sum, room) => sum + room.occupiedBeds, 0);
      floor.vacantBeds = Math.max(0, floor.bedCount - floor.occupiedBeds);
    }

    const pgTenants = tenants.filter((tenant) => tenant.pgId === plan.id);
    const occupied = pgTenants.filter((tenant) => tenant.status === 'active').length;
    pgCounts.occupiedBeds = occupied;
    pgCounts.vacantBeds = Math.max(0, pgCounts.totalBeds - occupied);
    pgCounts.activeTenants = occupied;
    pgCounts.tenantsWithDues = pgTenants.filter((tenant) => tenant.hasDues).length;
    pgCounts.outstandingRentPaise = pgTenants.reduce(
      (sum, tenant) => sum + tenant.outstandingPaise,
      0,
    );
  });

  const expenses: DemoExpense[] = [
    {
      id: 'demo-exp-1',
      pgId: 'pg-sunrise',
      category: 'electricity',
      amountPaise: 485_000,
      expenseDate: `${currentMonth}-03`,
      billingMonth: currentMonth,
      vendor: 'BESCOM',
      description: 'Common area and room electricity bill',
      paymentMethod: 'bank_transfer',
      referenceNo: 'BESCOM-2026-12',
      receiptStoragePath: null,
      receiptFileName: null,
      status: 'active',
      voidedAt: null,
      voidedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-03T08:00:00.000Z`,
      updatedAt: `${currentMonth}-03T08:00:00.000Z`,
    },
    {
      id: 'demo-exp-2',
      pgId: 'pg-sunrise',
      category: 'salary',
      amountPaise: 1_500_000,
      expenseDate: `${currentMonth}-01`,
      billingMonth: currentMonth,
      vendor: 'Housekeeping staff',
      description: 'Monthly housekeeping salary',
      paymentMethod: 'cash',
      referenceNo: null,
      receiptStoragePath: null,
      receiptFileName: null,
      status: 'active',
      voidedAt: null,
      voidedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-01T08:00:00.000Z`,
      updatedAt: `${currentMonth}-01T08:00:00.000Z`,
    },
    {
      id: 'demo-exp-3',
      pgId: 'pg-lakeview',
      category: 'internet',
      amountPaise: 99_900,
      expenseDate: `${currentMonth}-02`,
      billingMonth: currentMonth,
      vendor: 'Airtel',
      description: 'Wi-Fi broadband monthly plan',
      paymentMethod: 'upi',
      referenceNo: 'AIRTEL-2026-12',
      receiptStoragePath: null,
      receiptFileName: null,
      status: 'active',
      voidedAt: null,
      voidedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-02T08:00:00.000Z`,
      updatedAt: `${currentMonth}-02T08:00:00.000Z`,
    },
    {
      id: 'demo-exp-4',
      pgId: 'pg-lakeview',
      category: 'water',
      amountPaise: 160_000,
      expenseDate: `${lastMonth}-18`,
      billingMonth: lastMonth,
      vendor: 'Water tanker',
      description: 'Extra water tanker supply',
      paymentMethod: 'cash',
      referenceNo: null,
      receiptStoragePath: null,
      receiptFileName: null,
      status: 'active',
      voidedAt: null,
      voidedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${lastMonth}-18T08:00:00.000Z`,
      updatedAt: `${lastMonth}-18T08:00:00.000Z`,
    },
  ];

  const complaints: DemoComplaint[] = [
    {
      id: 'demo-comp-1',
      pgId: 'pg-sunrise',
      tenantId: 'sunrise-t1',
      tenantName: 'Aarav Sharma',
      floorId: 'f0',
      floorNumber: 0,
      roomId: 'sunrise-101',
      roomNumber: '101',
      category: 'plumbing',
      title: 'Bathroom tap leak',
      description: 'The wash basin tap in room 101 leaks when it is closed.',
      priority: 'medium',
      status: 'open',
      photoPaths: [],
      resolutionNote: null,
      resolvedAt: null,
      resolvedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-02T08:30:00.000Z`,
      updatedAt: `${currentMonth}-02T08:30:00.000Z`,
    },
    {
      id: 'demo-comp-2',
      pgId: 'pg-sunrise',
      tenantId: null,
      tenantName: null,
      floorId: 'f1',
      floorNumber: 1,
      roomId: 'sunrise-203',
      roomNumber: '203',
      category: 'wifi',
      title: 'Slow Wi-Fi on first floor',
      description: 'The Wi-Fi signal is weak near room 203.',
      priority: 'low',
      status: 'in_progress',
      photoPaths: [],
      resolutionNote: null,
      resolvedAt: null,
      resolvedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-06T11:00:00.000Z`,
      updatedAt: `${currentMonth}-06T11:00:00.000Z`,
    },
    {
      id: 'demo-comp-3',
      pgId: 'pg-lakeview',
      tenantId: 'lakeview-t3',
      tenantName: 'Aditya Verma',
      floorId: 'f0',
      floorNumber: 0,
      roomId: 'lakeview-g2',
      roomNumber: 'G2',
      category: 'electrical',
      title: 'Tube light flickering',
      description: 'The tube light in room G2 flickers at night.',
      priority: 'high',
      status: 'open',
      photoPaths: [],
      resolutionNote: null,
      resolvedAt: null,
      resolvedBy: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-07T19:15:00.000Z`,
      updatedAt: `${currentMonth}-07T19:15:00.000Z`,
    },
    {
      id: 'demo-comp-4',
      pgId: 'pg-lakeview',
      tenantId: null,
      tenantName: null,
      floorId: null,
      floorNumber: null,
      roomId: null,
      roomNumber: null,
      category: 'housekeeping',
      title: 'Staircase cleaning',
      description: 'The staircase was not cleaned on Sunday.',
      priority: 'low',
      status: 'resolved',
      photoPaths: [],
      resolutionNote: 'Cleaning schedule updated.',
      resolvedAt: `${lastMonth}-23T09:00:00.000Z`,
      resolvedBy: OWNER_UID,
      createdBy: OWNER_UID,
      createdAt: `${lastMonth}-22T09:00:00.000Z`,
      updatedAt: `${lastMonth}-23T09:00:00.000Z`,
    },
  ];

  for (const pg of pgs) {
    pg.counts.openComplaints = complaints.filter(
      (item) => item.pgId === pg.id && (item.status === 'open' || item.status === 'in_progress'),
    ).length;
  }

  const notices: DemoNotice[] = [
    {
      id: 'demo-notice-1',
      pgId: 'pg-sunrise',
      title: 'Water tank cleaning on Sunday',
      body: 'The overhead water tank will be cleaned this Sunday from 10:00 AM to 12:00 PM. Please store drinking water in advance.',
      status: 'published',
      pinned: true,
      publishedAt: `${currentMonth}-04T06:00:00.000Z`,
      expiresAt: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-04T05:30:00.000Z`,
      updatedAt: `${currentMonth}-04T06:00:00.000Z`,
    },
    {
      id: 'demo-notice-2',
      pgId: 'pg-lakeview',
      title: 'Rent due reminder',
      body: 'Please clear any pending rent before the 10th of the month to avoid late charges.',
      status: 'published',
      pinned: false,
      publishedAt: `${currentMonth}-02T09:00:00.000Z`,
      expiresAt: null,
      createdBy: OWNER_UID,
      createdAt: `${currentMonth}-02T08:30:00.000Z`,
      updatedAt: `${currentMonth}-02T09:00:00.000Z`,
    },
  ];

  return {
    version: 1,
    users,
    pgs,
    floors,
    rooms,
    beds,
    tenants,
    bills,
    payments,
    receipts,
    checkouts: [],
    expenses,
    complaints,
    notices,
    counters,
  };
}

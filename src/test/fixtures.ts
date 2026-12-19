import type { OwnerSummary, UserProfile } from '@shared/types/auth';
import type {
  CheckoutDetails,
  PaymentDetails,
  ReceiptDetails,
  RentBillDetails,
  TenantDetails,
} from '@shared/types/billing';
import type { BedDetails, FloorDetails, PgDetails, PgSummary, RoomDetails } from '@shared/types/pg';

export function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'owner-1',
    email: 'owner@example.com',
    displayName: 'Asha Rao',
    phone: '+919876543210',
    role: 'pg_owner',
    status: 'active',
    mustChangePassword: false,
    pgIds: [],
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

export function makeOwner(overrides: Partial<OwnerSummary> = {}): OwnerSummary {
  return {
    uid: 'owner-1',
    email: 'owner@example.com',
    displayName: 'Asha Rao',
    phone: '+919876543210',
    status: 'active',
    mustChangePassword: true,
    pgIds: [],
    createdAt: '2026-12-19T08:00:00.000Z',
    ...overrides,
  };
}

export function makePg(overrides: Partial<PgSummary> = {}): PgSummary {
  return {
    id: 'pg-1',
    name: 'Sunrise PG',
    ownerId: 'owner-1',
    ownerName: 'Asha Rao',
    ownerEmail: 'owner@example.com',
    status: 'active',
    floorCount: 2,
    createdAt: '2026-12-19T08:00:00.000Z',
    ...overrides,
  };
}

export function makePgDetails(overrides: Partial<PgDetails> = {}): PgDetails {
  return {
    ...makePg(),
    address: {
      line1: '12 Lake Road',
      line2: null,
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
      country: 'India',
    },
    contactNumber: '+919876543210',
    settings: {
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      rentDueDay: 5,
      remindersEnabled: true,
      reminderDaysBefore: [3, 1, 0],
    },
    counts: {
      totalFloors: 2,
      totalRooms: 0,
      totalBeds: 0,
      occupiedBeds: 0,
      vacantBeds: 0,
      activeTenants: 0,
      tenantsWithDues: 0,
      outstandingRentPaise: 0,
      openComplaints: 0,
    },
    updatedAt: '2026-12-19T08:00:00.000Z',
    ...overrides,
  };
}

export function makeFloor(overrides: Partial<FloorDetails> = {}): FloorDetails {
  return {
    id: 'f0',
    pgId: 'pg-1',
    floorNumber: 0,
    label: 'Ground Floor',
    roomCount: 0,
    bedCount: 0,
    occupiedBeds: 0,
    vacantBeds: 0,
    ...overrides,
  };
}

export function makeRoom(overrides: Partial<RoomDetails> = {}): RoomDetails {
  return {
    id: 'room-1',
    pgId: 'pg-1',
    floorId: 'f0',
    floorNumber: 0,
    roomNumber: '101',
    roomNumberNormalized: '101',
    roomType: 2,
    rentPerBedPaise: 650_000,
    bedCount: 2,
    occupiedBeds: 0,
    vacantBeds: 2,
    createdAt: '2026-12-19T08:00:00.000Z',
    updatedAt: '2026-12-19T08:00:00.000Z',
    ...overrides,
  };
}

export function makeBed(overrides: Partial<BedDetails> = {}): BedDetails {
  return {
    id: 'room-1_b1',
    pgId: 'pg-1',
    floorId: 'f0',
    floorNumber: 0,
    roomId: 'room-1',
    roomNumber: '101',
    position: 1,
    label: 'Bed 1',
    status: 'vacant',
    currentTenantId: null,
    currentTenantName: null,
    ...overrides,
  };
}

export function makeTenant(overrides: Partial<TenantDetails> = {}): TenantDetails {
  return {
    id: 'tenant-1',
    pgId: 'pg-1',
    fullName: 'Aarav Sharma',
    phone: '+919876543210',
    email: null,
    emergencyContact: null,
    photoPath: null,
    joiningDate: '2026-12-01',
    depositReceivedPaise: 1_000_000,
    status: 'active',
    currentAssignment: {
      floorId: 'f0',
      floorNumber: 0,
      roomId: 'room-1',
      roomNumber: '101',
      bedId: 'room-1_b1',
      bedLabel: 'Bed 1',
    },
    outstandingPaise: 0,
    hasDues: false,
    lastPayment: null,
    checkedOutAt: null,
    lastCheckoutId: null,
    createdAt: '2026-12-01T06:00:00.000Z',
    updatedAt: '2026-12-01T06:00:00.000Z',
    createdBy: 'owner-1',
    ...overrides,
  };
}

export function makeBill(overrides: Partial<RentBillDetails> = {}): RentBillDetails {
  return {
    id: 'tenant-1_2026-12',
    pgId: 'pg-1',
    tenantId: 'tenant-1',
    tenantName: 'Aarav Sharma',
    floorId: 'f0',
    floorNumber: 0,
    roomId: 'room-1',
    roomNumber: '101',
    bedId: 'room-1_b1',
    bedLabel: 'Bed 1',
    billingMonth: '2026-12',
    dueDate: '2026-12-05',
    baseRentPaise: 750_000,
    adjustments: [],
    amountDuePaise: 750_000,
    amountPaidPaise: 0,
    balancePaise: 750_000,
    status: 'unpaid',
    lastPaymentAt: null,
    paidAt: null,
    reminderCount: 0,
    lastReminderAt: null,
    lastReminderChannel: null,
    generatedBy: 'owner-1',
    createdAt: '2026-12-01T06:00:00.000Z',
    updatedAt: '2026-12-01T06:00:00.000Z',
    ...overrides,
  };
}

export function makePayment(overrides: Partial<PaymentDetails> = {}): PaymentDetails {
  return {
    id: 'pay-1',
    pgId: 'pg-1',
    tenantId: 'tenant-1',
    tenantName: 'Aarav Sharma',
    billId: 'tenant-1_2026-12',
    billingMonth: '2026-12',
    kind: 'payment',
    amountPaise: 400_000,
    method: 'cash',
    paidAt: '2026-12-10T10:00:00.000Z',
    collectedMonth: '2026-12',
    referenceNo: null,
    notes: null,
    status: 'completed',
    reversalOfPaymentId: null,
    reversedByPaymentId: null,
    receiptId: 'pay-1',
    recordedBy: 'owner-1',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

export function makeReceipt(overrides: Partial<ReceiptDetails> = {}): ReceiptDetails {
  return {
    id: 'pay-1',
    pgId: 'pg-1',
    paymentId: 'pay-1',
    kind: 'receipt',
    receiptNumber: 'R-202612-000001',
    tenantId: 'tenant-1',
    tenantName: 'Aarav Sharma',
    billingMonth: '2026-12',
    amountPaise: 400_000,
    status: 'generated',
    storagePath: null,
    fileName: 'R-202612-000001.pdf',
    error: null,
    generatedAt: '2026-12-10T10:00:00.000Z',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    createdBy: 'owner-1',
    ...overrides,
  };
}

export function makeCheckout(overrides: Partial<CheckoutDetails> = {}): CheckoutDetails {
  return {
    id: 'checkout-1',
    pgId: 'pg-1',
    tenantId: 'tenant-1',
    tenantName: 'Aarav Sharma',
    assignment: {
      floorId: 'f0',
      floorNumber: 0,
      roomId: 'room-1',
      roomNumber: '101',
      bedId: 'room-1_b1',
      bedLabel: 'Bed 1',
    },
    joiningDate: '2026-12-01',
    checkoutDate: '2026-12-19',
    depositHeldPaise: 1_000_000,
    outstandingRentPaise: 0,
    rentPaidFromDepositPaise: 0,
    paymentIds: [],
    deductions: [],
    deductionsTotalPaise: 0,
    refundablePaise: 1_000_000,
    refundMethod: 'upi',
    refundReference: null,
    status: 'completed',
    completedAt: '2026-12-19T10:00:00.000Z',
    completedBy: 'owner-1',
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
    createdBy: 'owner-1',
    ...overrides,
  };
}

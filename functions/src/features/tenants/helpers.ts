import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { BillAdjustment, CheckoutDetails } from '../../../../shared/types/billing';
import type {
  Assignment,
  LastPayment,
  RentBillDetails,
  TenantDetails,
} from '../../../../shared/types/billing';

import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { toIsoString } from '../pg/helpers';

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function mapAssignment(value: unknown): Assignment | null {
  const data = asRecord(value);
  if (
    typeof data.floorId !== 'string' ||
    typeof data.floorNumber !== 'number' ||
    typeof data.roomId !== 'string' ||
    typeof data.roomNumber !== 'string' ||
    typeof data.bedId !== 'string' ||
    typeof data.bedLabel !== 'string'
  ) {
    return null;
  }
  return {
    floorId: data.floorId,
    floorNumber: data.floorNumber,
    roomId: data.roomId,
    roomNumber: data.roomNumber,
    bedId: data.bedId,
    bedLabel: data.bedLabel,
  };
}

function mapLastPayment(value: unknown): LastPayment | null {
  const data = asRecord(value);
  if (
    typeof data.paymentId !== 'string' ||
    typeof data.amountPaise !== 'number' ||
    typeof data.method !== 'string' ||
    typeof data.billingMonth !== 'string'
  ) {
    return null;
  }
  return {
    paymentId: data.paymentId,
    paidAt: toIsoString(data.paidAt),
    amountPaise: data.amountPaise,
    method: data.method as LastPayment['method'],
    billingMonth: data.billingMonth,
  };
}

export function tenantFromData(tenantId: string, raw: Record<string, unknown>): TenantDetails {
  const contact = asRecord(raw.emergencyContact);
  const emergencyContact =
    typeof contact.name === 'string' && typeof contact.phone === 'string'
      ? {
          name: contact.name,
          phone: contact.phone,
          relation: typeof contact.relation === 'string' ? contact.relation : null,
        }
      : null;

  return {
    id: tenantId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    fullName: typeof raw.fullName === 'string' ? raw.fullName : '',
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    email: typeof raw.email === 'string' ? raw.email : null,
    emergencyContact,
    photoPath: typeof raw.photoPath === 'string' ? raw.photoPath : null,
    joiningDate: typeof raw.joiningDate === 'string' ? raw.joiningDate : '',
    depositReceivedPaise: readNumber(raw.depositReceivedPaise),
    status: raw.status === 'checked_out' ? 'checked_out' : 'active',
    currentAssignment: mapAssignment(raw.currentAssignment),
    outstandingPaise: readNumber(raw.outstandingPaise),
    hasDues: raw.hasDues === true,
    lastPayment: mapLastPayment(raw.lastPayment),
    checkedOutAt: toIsoString(raw.checkedOutAt),
    lastCheckoutId: typeof raw.lastCheckoutId === 'string' ? raw.lastCheckoutId : null,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
  };
}

export function billFromData(billId: string, raw: Record<string, unknown>): RentBillDetails {
  const adjustments: BillAdjustment[] = Array.isArray(raw.adjustments)
    ? raw.adjustments.map((entry) => {
        const item = asRecord(entry);
        return {
          id: typeof item.id === 'string' ? item.id : '',
          label: typeof item.label === 'string' ? item.label : '',
          amountPaise: readNumber(item.amountPaise),
          reason: typeof item.reason === 'string' ? item.reason : '',
          createdAt: toIsoString(item.createdAt),
          createdBy: typeof item.createdBy === 'string' ? item.createdBy : '',
        };
      })
    : [];

  return {
    id: billId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    tenantId: typeof raw.tenantId === 'string' ? raw.tenantId : '',
    tenantName: typeof raw.tenantName === 'string' ? raw.tenantName : '',
    floorId: typeof raw.floorId === 'string' ? raw.floorId : '',
    floorNumber: readNumber(raw.floorNumber),
    roomId: typeof raw.roomId === 'string' ? raw.roomId : '',
    roomNumber: typeof raw.roomNumber === 'string' ? raw.roomNumber : '',
    bedId: typeof raw.bedId === 'string' ? raw.bedId : '',
    bedLabel: typeof raw.bedLabel === 'string' ? raw.bedLabel : '',
    billingMonth: typeof raw.billingMonth === 'string' ? raw.billingMonth : '',
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : '',
    baseRentPaise: readNumber(raw.baseRentPaise),
    adjustments,
    amountDuePaise: readNumber(raw.amountDuePaise),
    amountPaidPaise: readNumber(raw.amountPaidPaise),
    balancePaise: readNumber(raw.balancePaise),
    status:
      raw.status === 'partial' ||
      raw.status === 'paid' ||
      raw.status === 'waived' ||
      raw.status === 'void'
        ? raw.status
        : 'unpaid',
    lastPaymentAt: toIsoString(raw.lastPaymentAt),
    paidAt: toIsoString(raw.paidAt),
    reminderCount: readNumber(raw.reminderCount),
    lastReminderAt: toIsoString(raw.lastReminderAt),
    lastReminderChannel:
      typeof raw.lastReminderChannel === 'string' ? raw.lastReminderChannel : null,
    generatedBy: typeof raw.generatedBy === 'string' ? raw.generatedBy : '',
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export function checkoutFromData(
  checkoutId: string,
  raw: Record<string, unknown>,
): CheckoutDetails {
  const deductions = Array.isArray(raw.deductions)
    ? raw.deductions.map((entry) => {
        const item = asRecord(entry);
        return {
          label: typeof item.label === 'string' ? item.label : '',
          amountPaise: readNumber(item.amountPaise),
          note: typeof item.note === 'string' ? item.note : null,
        };
      })
    : [];

  return {
    id: checkoutId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    tenantId: typeof raw.tenantId === 'string' ? raw.tenantId : '',
    tenantName: typeof raw.tenantName === 'string' ? raw.tenantName : '',
    assignment: mapAssignment(raw.assignment) ?? {
      floorId: '',
      floorNumber: 0,
      roomId: '',
      roomNumber: '',
      bedId: '',
      bedLabel: '',
    },
    joiningDate: typeof raw.joiningDate === 'string' ? raw.joiningDate : '',
    checkoutDate: typeof raw.checkoutDate === 'string' ? raw.checkoutDate : '',
    depositHeldPaise: readNumber(raw.depositHeldPaise),
    outstandingRentPaise: readNumber(raw.outstandingRentPaise),
    rentPaidFromDepositPaise: readNumber(raw.rentPaidFromDepositPaise),
    paymentIds: Array.isArray(raw.paymentIds)
      ? raw.paymentIds.filter((item): item is string => typeof item === 'string')
      : [],
    deductions,
    deductionsTotalPaise: readNumber(raw.deductionsTotalPaise),
    refundablePaise: readNumber(raw.refundablePaise),
    refundMethod:
      typeof raw.refundMethod === 'string'
        ? (raw.refundMethod as CheckoutDetails['refundMethod'])
        : null,
    refundReference: typeof raw.refundReference === 'string' ? raw.refundReference : null,
    status:
      raw.status === 'draft' || raw.status === 'cancelled' || raw.status === 'completed'
        ? raw.status
        : 'completed',
    completedAt: toIsoString(raw.completedAt),
    completedBy: typeof raw.completedBy === 'string' ? raw.completedBy : null,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
  };
}

export async function readTenant(pgId: string, tenantId: string): Promise<TenantDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('tenants').doc(tenantId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.TENANT_NOT_FOUND,
      'This tenant no longer exists.',
    );
  }
  return tenantFromData(tenantId, data);
}

export async function readBill(pgId: string, billId: string): Promise<RentBillDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('rentBills').doc(billId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError('not-found', ERROR_CODES.BILL_NOT_FOUND, 'This bill no longer exists.');
  }
  return billFromData(billId, data);
}

export async function readCheckout(pgId: string, checkoutId: string): Promise<CheckoutDetails> {
  const snapshot = await db
    .collection('pgs')
    .doc(pgId)
    .collection('checkouts')
    .doc(checkoutId)
    .get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.CHECKOUT_INVALID,
      'This checkout was not found.',
    );
  }
  return checkoutFromData(checkoutId, data);
}

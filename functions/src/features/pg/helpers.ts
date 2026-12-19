import { Timestamp, type DocumentData, type Transaction } from 'firebase-admin/firestore';

import { DEFAULT_RENT_DUE_DAY, DEFAULT_TIMEZONE } from '../../../../shared/constants/pg';
import { ERROR_CODES } from '../../../../shared/constants/errors';
import type {
  Address,
  PgCounts,
  PgDetails,
  PgSettings,
  PgStatus,
} from '../../../../shared/types/pg';

import type { Actor } from '../../lib/authz';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';

export function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function readAddress(value: unknown): Address {
  const data = isRecord(value) ? value : {};
  return {
    line1: typeof data.line1 === 'string' ? data.line1 : '',
    line2: typeof data.line2 === 'string' && data.line2 !== '' ? data.line2 : null,
    city: typeof data.city === 'string' ? data.city : '',
    state: typeof data.state === 'string' ? data.state : '',
    pincode: typeof data.pincode === 'string' ? data.pincode : '',
    country: typeof data.country === 'string' && data.country !== '' ? data.country : 'India',
  };
}

export function toStoredAddress(input: Address): Address {
  return {
    line1: input.line1,
    line2: input.line2 && input.line2 !== '' ? input.line2 : null,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    country: input.country,
  };
}

export function readSettings(value: unknown): PgSettings {
  const data = isRecord(value) ? value : {};
  const reminderDaysBefore = Array.isArray(data.reminderDaysBefore)
    ? data.reminderDaysBefore.filter((item): item is number => typeof item === 'number')
    : [];

  return {
    timezone:
      typeof data.timezone === 'string' && data.timezone !== '' ? data.timezone : DEFAULT_TIMEZONE,
    currency: 'INR',
    rentDueDay: readNumber(data.rentDueDay, DEFAULT_RENT_DUE_DAY),
    remindersEnabled: data.remindersEnabled !== false,
    reminderDaysBefore: reminderDaysBefore.length > 0 ? reminderDaysBefore : [3, 1, 0],
  };
}

export function readCounts(value: unknown): PgCounts {
  const data = isRecord(value) ? value : {};
  return {
    totalFloors: readNumber(data.totalFloors),
    totalRooms: readNumber(data.totalRooms),
    totalBeds: readNumber(data.totalBeds),
    occupiedBeds: readNumber(data.occupiedBeds),
    vacantBeds: readNumber(data.vacantBeds),
    activeTenants: readNumber(data.activeTenants),
    tenantsWithDues: readNumber(data.tenantsWithDues),
    outstandingRentPaise: readNumber(data.outstandingRentPaise),
    openComplaints: readNumber(data.openComplaints),
  };
}

export function pgDetailsFromData(pgId: string, data: Record<string, unknown>): PgDetails {
  const status: PgStatus = data.status === 'archived' ? 'archived' : 'active';

  return {
    id: pgId,
    name: typeof data.name === 'string' ? data.name : '',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
    ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : '',
    status,
    floorCount: readNumber(data.floorCount, 1),
    createdAt: toIsoString(data.createdAt),
    address: readAddress(data.address),
    contactNumber: typeof data.contactNumber === 'string' ? data.contactNumber : '',
    settings: readSettings(data.settings),
    counts: readCounts(data.counts),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export async function readPgDetails(pgId: string): Promise<PgDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).get();
  const data: DocumentData | undefined = snapshot.data();

  if (!snapshot.exists || !data) {
    throw new FunctionError('not-found', ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
  }

  return pgDetailsFromData(pgId, data);
}

/**
 * Re-check the caller and PG state inside the transaction. Authz checks the
 * actor before the transaction starts, but membership and status can change
 * while the command waits to commit.
 */
export async function readOwnedPgForUpdate(
  transaction: Transaction,
  actor: Actor,
  pgId: string,
): Promise<Record<string, unknown>> {
  const userRef = db.collection('users').doc(actor.uid);
  const pgRef = db.collection('pgs').doc(pgId);

  const userSnapshot = await transaction.get(userRef);
  const pgSnapshot = await transaction.get(pgRef);
  const userData: Record<string, unknown> | undefined = userSnapshot.data();
  const pgData: Record<string, unknown> | undefined = pgSnapshot.data();

  if (!userSnapshot.exists || !userData) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.PROFILE_NOT_FOUND,
      'Your account profile is missing. Contact the administrator.',
    );
  }

  if (userData.status !== 'active') {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.ACCOUNT_DISABLED,
      'This account is disabled. Contact the administrator.',
    );
  }

  if (
    userData.role !== 'pg_owner' ||
    userData.mustChangePassword !== false ||
    !Array.isArray(userData.pgIds) ||
    !userData.pgIds.includes(pgId)
  ) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to manage this PG.',
    );
  }

  if (!pgSnapshot.exists || !pgData) {
    throw new FunctionError('not-found', ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
  }

  if (pgData.ownerId !== actor.uid) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to manage this PG.',
    );
  }

  if (pgData.status !== 'active') {
    throw new FunctionError(
      'failed-precondition',
      ERROR_CODES.PG_ARCHIVED,
      'This PG is archived and cannot be changed.',
    );
  }

  return pgData;
}

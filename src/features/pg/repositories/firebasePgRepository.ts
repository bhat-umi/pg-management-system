import { doc, getDoc, Timestamp, type DocumentData } from 'firebase/firestore';

import { ERROR_CODES } from '@shared/constants/errors';
import { DEFAULT_RENT_DUE_DAY, DEFAULT_TIMEZONE } from '@shared/constants/pg';
import type {
  Address,
  PgCounts,
  PgDetails,
  PgSettings,
  PgStatus,
  PgSummary,
} from '@shared/types/pg';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type {
  CreatePgCommand,
  PgRepository,
  UpdateFloorCountCommand,
  UpdatePgCommand,
  UpdatePgSettingsCommand,
} from './pgRepository.interface';

function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readStatus(value: unknown): PgStatus | null {
  return value === 'active' || value === 'archived' ? value : null;
}

function readAddress(value: unknown): Address {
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

function readSettings(value: unknown): PgSettings {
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

function readCounts(value: unknown): PgCounts {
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

function mapPgDetails(id: string, data: DocumentData): PgDetails | null {
  const status = readStatus(data.status);
  if (
    !status ||
    typeof data.name !== 'string' ||
    typeof data.ownerId !== 'string' ||
    typeof data.floorCount !== 'number'
  ) {
    return null;
  }

  return {
    id,
    name: data.name,
    ownerId: data.ownerId,
    ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
    ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : '',
    status,
    floorCount: data.floorCount,
    createdAt: toIsoString(data.createdAt),
    address: readAddress(data.address),
    contactNumber: typeof data.contactNumber === 'string' ? data.contactNumber : '',
    settings: readSettings(data.settings),
    counts: readCounts(data.counts),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function toSummary(pg: PgDetails): PgSummary {
  return {
    id: pg.id,
    name: pg.name,
    ownerId: pg.ownerId,
    ownerName: pg.ownerName,
    ownerEmail: pg.ownerEmail,
    status: pg.status,
    floorCount: pg.floorCount,
    createdAt: pg.createdAt,
  };
}

export const firebasePgRepository: PgRepository = {
  async listByIds(ids) {
    const uniqueIds = Array.from(new Set(ids)).filter((id) => id.length > 0);

    try {
      const db = getFirebaseDb();
      const snapshots = await Promise.all(uniqueIds.map((id) => getDoc(doc(db, 'pgs', id))));

      return snapshots
        .map((snapshot) => (snapshot.exists() ? mapPgDetails(snapshot.id, snapshot.data()) : null))
        .filter((pg): pg is PgDetails => pg !== null)
        .map(toSummary);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async getById(pgId) {
    try {
      const snapshot = await getDoc(doc(getFirebaseDb(), 'pgs', pgId));
      const pg = snapshot.exists() ? mapPgDetails(snapshot.id, snapshot.data()) : null;
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      return pg;
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createPg(input: CreatePgCommand) {
    try {
      return await callFunction<CreatePgCommand, { pg: PgDetails }>('createPg', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updatePg(input: UpdatePgCommand) {
    try {
      return await callFunction<UpdatePgCommand, { pg: PgDetails }>('updatePg', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updateFloorCount(input: UpdateFloorCountCommand) {
    try {
      return await callFunction<UpdateFloorCountCommand, { pg: PgDetails }>(
        'updateFloorCount',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updatePgSettings(input: UpdatePgSettingsCommand) {
    try {
      return await callFunction<UpdatePgSettingsCommand, { pg: PgDetails }>(
        'updatePgSettings',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

import {
  collection,
  getDocs,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';

import type { AccountStatus, UserRole } from '@shared/constants/auth';
import type {
  CreateOwnerResult,
  DeleteOwnerResult,
  OwnerSummary,
  ReissueTemporaryPasswordResult,
  UpdateOwnerResult,
} from '@shared/types/auth';
import type { PgStatus, PgSummary } from '@shared/types/pg';

import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type {
  AdminRepository,
  CreateOwnerCommand,
  UpdateOwnerCommand,
} from './adminRepository.interface';

function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function readRole(value: unknown): UserRole | null {
  return value === 'super_admin' || value === 'pg_owner' ? value : null;
}

function readStatus(value: unknown): AccountStatus | null {
  return value === 'active' || value === 'disabled' ? value : null;
}

function readPgStatus(value: unknown): PgStatus | null {
  return value === 'active' || value === 'archived' ? value : null;
}

function mapOwner(uid: string, data: DocumentData): OwnerSummary | null {
  const role = readRole(data.role);
  const status = readStatus(data.status);

  if (
    role !== 'pg_owner' ||
    !status ||
    typeof data.email !== 'string' ||
    typeof data.displayName !== 'string'
  ) {
    return null;
  }

  return {
    uid,
    email: data.email,
    displayName: data.displayName,
    phone: typeof data.phone === 'string' ? data.phone : null,
    status,
    mustChangePassword: data.mustChangePassword === true,
    pgIds: Array.isArray(data.pgIds)
      ? data.pgIds.filter((value): value is string => typeof value === 'string')
      : [],
    createdAt: toIsoString(data.createdAt),
  };
}

function mapPg(id: string, data: DocumentData): PgSummary | null {
  const status = readPgStatus(data.status);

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
  };
}

export const firebaseAdminRepository: AdminRepository = {
  async listOwners() {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'users'),
          where('role', '==', 'pg_owner'),
          orderBy('createdAt', 'desc'),
        ),
      );

      return snapshot.docs
        .map((item) => mapOwner(item.id, item.data()))
        .filter((owner): owner is OwnerSummary => owner !== null);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listPgs() {
    try {
      const snapshot = await getDocs(
        query(collection(getFirebaseDb(), 'pgs'), orderBy('createdAt', 'desc')),
      );

      return snapshot.docs
        .map((item) => mapPg(item.id, item.data()))
        .filter((pg): pg is PgSummary => pg !== null);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createOwner(input: CreateOwnerCommand) {
    return callFunction<CreateOwnerCommand, CreateOwnerResult>('adminCreateOwner', input);
  },

  async updateOwner(input: UpdateOwnerCommand) {
    return callFunction<UpdateOwnerCommand, UpdateOwnerResult>('adminUpdateOwner', input);
  },

  async disableOwner(uid: string) {
    return callFunction<{ uid: string }, UpdateOwnerResult>('adminDisableOwner', { uid });
  },

  async enableOwner(uid: string) {
    return callFunction<{ uid: string }, UpdateOwnerResult>('adminEnableOwner', { uid });
  },

  async deleteOwner(uid: string) {
    return callFunction<{ uid: string }, DeleteOwnerResult>('adminDeleteOwner', { uid });
  },

  async reissueTemporaryPassword(uid: string) {
    return callFunction<{ uid: string }, ReissueTemporaryPasswordResult>(
      'adminReissueTemporaryPassword',
      { uid },
    );
  },
};

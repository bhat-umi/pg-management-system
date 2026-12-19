import type { UserRecord } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { OwnerSummary } from '../../../../shared/types/auth';

import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';

export function hasAuthErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === code
  );
}

export async function findAuthUserByEmail(email: string): Promise<UserRecord | null> {
  try {
    return await auth.getUserByEmail(email);
  } catch (error) {
    if (hasAuthErrorCode(error, 'auth/user-not-found')) {
      return null;
    }
    throw error;
  }
}

export function ownerRef(uid: string) {
  return db.collection('users').doc(uid);
}

export function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

export function ownerSummaryFromData(uid: string, data: Record<string, unknown>): OwnerSummary {
  const status = data.status;
  const mustChangePassword = data.mustChangePassword;
  const pgIds = data.pgIds;

  if (
    (status !== 'active' && status !== 'disabled') ||
    typeof mustChangePassword !== 'boolean' ||
    typeof data.email !== 'string' ||
    typeof data.displayName !== 'string'
  ) {
    throw new FunctionError(
      'internal',
      ERROR_CODES.INTERNAL_ERROR,
      'The owner profile is not valid.',
    );
  }

  return {
    uid,
    email: data.email,
    displayName: data.displayName,
    phone: typeof data.phone === 'string' ? data.phone : null,
    status,
    mustChangePassword,
    pgIds: Array.isArray(pgIds)
      ? pgIds.filter((value): value is string => typeof value === 'string')
      : [],
    createdAt: toIsoString(data.createdAt),
  };
}

export async function readOwnerSummary(uid: string): Promise<OwnerSummary> {
  const snapshot = await ownerRef(uid).get();
  const data: Record<string, unknown> | undefined = snapshot.data();

  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.OWNER_NOT_FOUND,
      'This owner account no longer exists.',
    );
  }

  return ownerSummaryFromData(uid, data);
}

export interface OwnerAccount {
  uid: string;
  profile: Record<string, unknown>;
  authUser: UserRecord | null;
}

/**
 * Loads the profile and Auth record for a target account. The profile must
 * exist and must be a PG Owner. A missing Auth record is reported as null so
 * repair paths can still handle a broken account.
 */
export async function loadOwnerAccount(uid: string): Promise<OwnerAccount> {
  const snapshot = await ownerRef(uid).get();
  const profile: Record<string, unknown> | undefined = snapshot.data();

  if (!snapshot.exists || !profile) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.OWNER_NOT_FOUND,
      'This owner account no longer exists.',
    );
  }

  if (profile.role !== 'pg_owner') {
    throw new FunctionError(
      'failed-precondition',
      ERROR_CODES.OWNER_TARGET_INVALID,
      'This account cannot be managed as a PG Owner.',
    );
  }

  let authUser: UserRecord | null = null;
  try {
    authUser = await auth.getUser(uid);
  } catch (error) {
    if (!hasAuthErrorCode(error, 'auth/user-not-found')) {
      throw error;
    }
  }

  return { uid, profile, authUser };
}

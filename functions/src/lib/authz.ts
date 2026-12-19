import type { CallableRequest } from 'firebase-functions/v2/https';

import { ERROR_CODES } from '../../../shared/constants/errors';

import { FunctionError } from './errors';
import { db } from './firebase';

export interface Actor {
  uid: string;
  role: 'super_admin' | 'pg_owner';
  email: string;
  displayName: string;
  phone: string | null;
  mustChangePassword: boolean;
  pgIds: string[];
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/**
 * Resolve the caller from the verified Auth token and the fresh user document.
 * Both role sources must agree. Admin SDK bypasses Firestore Rules, so this is
 * the server-side security boundary.
 */
export async function getActor(request: CallableRequest): Promise<Actor> {
  if (!request.auth) {
    throw new FunctionError('unauthenticated', ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.');
  }

  const snapshot = await db.collection('users').doc(request.auth.uid).get();
  const data: Record<string, unknown> | undefined = snapshot.data();

  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.PROFILE_NOT_FOUND,
      'Your account profile is missing. Contact the administrator.',
    );
  }

  const role = data.role;
  if (role !== 'pg_owner' && role !== 'super_admin') {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to do this.',
    );
  }

  if (data.status !== 'active') {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.ACCOUNT_DISABLED,
      'This account is disabled. Contact the administrator.',
    );
  }

  const tokenRole: unknown = request.auth.token.role;
  if (tokenRole !== role) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'Your session role is out of date. Sign in again.',
    );
  }

  return {
    uid: request.auth.uid,
    role,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    phone: typeof data.phone === 'string' ? data.phone : null,
    mustChangePassword: data.mustChangePassword === true,
    pgIds: readStringArray(data.pgIds),
  };
}

export async function requireSuperAdmin(request: CallableRequest): Promise<Actor> {
  const actor = await getActor(request);

  if (actor.role !== 'super_admin' || actor.mustChangePassword) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'Only an active Super Admin can do this.',
    );
  }

  return actor;
}

export async function requireOwnerActor(request: CallableRequest): Promise<Actor> {
  const actor = await getActor(request);

  if (actor.role !== 'pg_owner') {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'Only a PG Owner can do this.',
    );
  }

  return actor;
}

/**
 * Owner gate for PG business commands. The first-login password change is the
 * only command allowed while mustChangePassword is still true.
 */
export async function requireActiveOwner(request: CallableRequest): Promise<Actor> {
  const actor = await requireOwnerActor(request);

  if (actor.mustChangePassword) {
    throw new FunctionError(
      'permission-denied',
      ERROR_CODES.FORBIDDEN,
      'Change your temporary password before continuing.',
    );
  }

  return actor;
}

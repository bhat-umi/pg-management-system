import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { ownerUidCallableSchema } from '../../../../shared/schemas/auth';
import type { UpdateOwnerResult } from '../../../../shared/types/auth';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireSuperAdmin } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { loadOwnerAccount, ownerRef, readOwnerSummary } from './helpers';

/**
 * Disables the owner immediately at the profile level (so Rules deny access),
 * then disables the Auth user and revokes refresh tokens. Retrying the call is
 * safe if the Auth step fails after the profile was updated.
 */
export const adminDisableOwner = defineCallable<unknown, UpdateOwnerResult>(
  'adminDisableOwner',
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const input = parseInput(ownerUidCallableSchema, request.data);
    const account = await loadOwnerAccount(input.uid);

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ownerRef(account.uid));
      const data = snapshot.data();

      if (!snapshot.exists || !data) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.OWNER_NOT_FOUND,
          'This owner account no longer exists.',
        );
      }
      if (data.role !== 'pg_owner') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.OWNER_TARGET_INVALID,
          'This account cannot be managed as a PG Owner.',
        );
      }

      if (data.status === 'disabled') {
        return;
      }

      const now = FieldValue.serverTimestamp();
      transaction.update(ownerRef(account.uid), {
        status: 'disabled',
        disabledAt: now,
        updatedAt: now,
      });
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'super_admin',
          action: 'owner.disable',
          targetType: 'user',
          targetId: account.uid,
          summary: `Disabled PG Owner account for ${String(data.email ?? '')}.`,
        }),
      );
    });

    if (account.authUser) {
      await auth.updateUser(account.uid, { disabled: true });
      await auth.revokeRefreshTokens(account.uid);
    }

    return { owner: await readOwnerSummary(account.uid) };
  },
);

/**
 * Enables the Auth user first, then sets the profile to active in a
 * transaction. If the transaction fails, Rules still deny because the profile
 * remains disabled, and the admin can retry.
 */
export const adminEnableOwner = defineCallable<unknown, UpdateOwnerResult>(
  'adminEnableOwner',
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const input = parseInput(ownerUidCallableSchema, request.data);
    const account = await loadOwnerAccount(input.uid);

    if (!account.authUser) {
      throw new FunctionError(
        'not-found',
        ERROR_CODES.OWNER_NOT_FOUND,
        'The sign-in account for this owner was not found.',
      );
    }

    await auth.updateUser(account.uid, { disabled: false });

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ownerRef(account.uid));
      const data = snapshot.data();

      if (!snapshot.exists || !data) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.OWNER_NOT_FOUND,
          'This owner account no longer exists.',
        );
      }
      if (data.role !== 'pg_owner') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.OWNER_TARGET_INVALID,
          'This account cannot be managed as a PG Owner.',
        );
      }

      if (data.status === 'active') {
        return;
      }

      transaction.update(ownerRef(account.uid), {
        status: 'active',
        disabledAt: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'super_admin',
          action: 'owner.enable',
          targetType: 'user',
          targetId: account.uid,
          summary: `Enabled PG Owner account for ${String(data.email ?? '')}.`,
        }),
      );
    });

    return { owner: await readOwnerSummary(account.uid) };
  },
);

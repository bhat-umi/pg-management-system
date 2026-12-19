import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { ownerUidCallableSchema } from '../../../../shared/schemas/auth';
import type { DeleteOwnerResult } from '../../../../shared/types/auth';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireSuperAdmin } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { hasAuthErrorCode, loadOwnerAccount, ownerRef } from './helpers';

/**
 * Deletes an owner only when no PG references the owner. The profile is
 * disabled first so Rules deny access immediately, then Auth is removed, then
 * the profile is deleted with an audit record.
 */
export const adminDeleteOwner = defineCallable<unknown, DeleteOwnerResult>(
  'adminDeleteOwner',
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const input = parseInput(ownerUidCallableSchema, request.data);
    const uid = input.uid;

    const account = await loadOwnerAccount(uid);

    const pgSnapshot = await db.collection('pgs').where('ownerId', '==', uid).limit(1).get();

    if (!pgSnapshot.empty) {
      throw new FunctionError(
        'failed-precondition',
        ERROR_CODES.OWNER_HAS_PGS,
        'Delete the owner’s PGs before deleting the owner.',
      );
    }

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ownerRef(uid));
      const data = snapshot.data();

      if (!snapshot.exists || !data) {
        return;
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
      transaction.update(ownerRef(uid), {
        status: 'disabled',
        disabledAt: now,
        updatedAt: now,
      });
    });

    if (account.authUser) {
      try {
        await auth.deleteUser(uid);
      } catch (error) {
        if (!hasAuthErrorCode(error, 'auth/user-not-found')) {
          throw error;
        }
      }
    }

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ownerRef(uid));
      const data = snapshot.data();

      if (!snapshot.exists || !data) {
        return;
      }
      if (data.role !== 'pg_owner') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.OWNER_TARGET_INVALID,
          'This account cannot be managed as a PG Owner.',
        );
      }

      transaction.delete(ownerRef(uid));
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'super_admin',
          action: 'owner.delete',
          targetType: 'user',
          targetId: uid,
          summary: `Deleted PG Owner account for ${typeof account.profile.email === 'string' ? account.profile.email : 'unknown email'}.`,
        }),
      );
    });

    return { uid };
  },
);

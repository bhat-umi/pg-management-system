import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { ownerUidCallableSchema } from '../../../../shared/schemas/auth';
import type { ReissueTemporaryPasswordResult } from '../../../../shared/types/auth';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireSuperAdmin } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';
import { generateTemporaryPassword } from '../../lib/password';
import { parseInput } from '../../lib/validation';

import { loadOwnerAccount, ownerRef, readOwnerSummary } from './helpers';

/**
 * Issues a new temporary password. The force-change flag is set before the
 * password changes, so a partial failure never leaves a temporary password
 * usable without the forced-change gate.
 */
export const adminReissueTemporaryPassword = defineCallable<
  unknown,
  ReissueTemporaryPasswordResult
>('adminReissueTemporaryPassword', async (request) => {
  const actor = await requireSuperAdmin(request);
  const input = parseInput(ownerUidCallableSchema, request.data);
  const uid = input.uid;

  const account = await loadOwnerAccount(uid);
  if (!account.authUser) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.OWNER_NOT_FOUND,
      'The sign-in account for this owner was not found.',
    );
  }

  const temporaryPassword = generateTemporaryPassword();

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ownerRef(uid));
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

    transaction.update(ownerRef(uid), {
      mustChangePassword: true,
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.create(
      newAuditRef(),
      createAuditData({
        actorUid: actor.uid,
        actorRole: 'super_admin',
        action: 'owner.reissue_temporary_password',
        targetType: 'user',
        targetId: uid,
        summary: `Issued a new temporary password for ${String(data.email ?? '')}.`,
      }),
    );
  });

  await auth.updateUser(uid, { password: temporaryPassword });
  await auth.revokeRefreshTokens(uid);

  return {
    owner: await readOwnerSummary(uid),
    temporaryPassword,
  };
});

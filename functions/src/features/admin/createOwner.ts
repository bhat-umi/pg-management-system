import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { createOwnerCallableSchema } from '../../../../shared/schemas/auth';
import type { CreateOwnerResult } from '../../../../shared/types/auth';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireSuperAdmin } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';
import { generateTemporaryPassword } from '../../lib/password';
import { parseInput } from '../../lib/validation';

import {
  findAuthUserByEmail,
  hasAuthErrorCode,
  ownerRef,
  ownerSummaryFromData,
  readOwnerSummary,
} from './helpers';

const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Creates an owner Auth account, sets the role claim, writes the profile, and
 * returns a one-time temporary password. The password is never stored.
 */
export const adminCreateOwner = defineCallable<unknown, CreateOwnerResult>(
  'adminCreateOwner',
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const input = parseInput(createOwnerCallableSchema, request.data);

    const displayName = input.displayName.trim();
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim() === '' ? null : input.phone.trim();

    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_adminCreateOwner_${input.idempotencyKey}`);

    const previousAttempt = await idempotencyRef.get();
    if (previousAttempt.exists) {
      const previousData: Record<string, unknown> | undefined = previousAttempt.data();
      const ownerUid = previousData?.resultRef;
      if (typeof ownerUid === 'string' && ownerUid.length > 0) {
        const snapshot = await ownerRef(ownerUid).get();
        const data: Record<string, unknown> | undefined = snapshot.data();
        if (snapshot.exists && data) {
          return {
            owner: ownerSummaryFromData(ownerUid, data),
            temporaryPassword: null,
          };
        }
      }

      throw new FunctionError(
        'failed-precondition',
        ERROR_CODES.REQUEST_FAILED,
        'This request was already used. Try again with a new request.',
      );
    }

    const existingUser = await findAuthUserByEmail(email);
    if (existingUser) {
      throw new FunctionError(
        'already-exists',
        ERROR_CODES.OWNER_EMAIL_IN_USE,
        'An account already uses this email address.',
      );
    }

    const temporaryPassword = generateTemporaryPassword();

    let createdUid: string | null = null;
    let committed = false;

    try {
      let created;
      try {
        created = await auth.createUser({
          email,
          password: temporaryPassword,
          displayName,
          disabled: false,
        });
      } catch (error) {
        if (hasAuthErrorCode(error, 'auth/email-already-exists')) {
          throw new FunctionError(
            'already-exists',
            ERROR_CODES.OWNER_EMAIL_IN_USE,
            'An account already uses this email address.',
          );
        }
        throw error;
      }

      createdUid = created.uid;
      await auth.setCustomUserClaims(created.uid, { role: 'pg_owner' });

      // This transaction only writes, so the callback has no await.
      // eslint-disable-next-line @typescript-eslint/require-await
      await db.runTransaction(async (transaction) => {
        const now = FieldValue.serverTimestamp();

        transaction.create(ownerRef(created.uid), {
          uid: created.uid,
          email,
          displayName,
          phone,
          role: 'pg_owner',
          status: 'active',
          mustChangePassword: true,
          pgIds: [],
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
          createdBy: actor.uid,
          disabledAt: null,
        });

        transaction.create(
          newAuditRef(),
          createAuditData({
            actorUid: actor.uid,
            actorRole: 'super_admin',
            action: 'owner.create',
            targetType: 'user',
            targetId: created.uid,
            summary: `Created PG Owner account for ${email}.`,
            metadata: { ownerUid: created.uid },
          }),
        );

        transaction.create(idempotencyRef, {
          uid: actor.uid,
          operation: 'adminCreateOwner',
          clientKey: input.idempotencyKey,
          status: 'completed',
          resultRef: created.uid,
          resultSummary: { ownerUid: created.uid },
          createdAt: now,
          expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
        });
      });

      committed = true;
    } catch (error) {
      if (createdUid && !committed) {
        try {
          await auth.deleteUser(createdUid);
        } catch (cleanupError) {
          console.error('Failed to clean up Auth user after owner create failure', cleanupError);
        }
      }
      throw error;
    }

    if (!createdUid) {
      throw new FunctionError(
        'internal',
        ERROR_CODES.INTERNAL_ERROR,
        'Could not create the owner account. Try again.',
      );
    }

    return {
      owner: await readOwnerSummary(createdUid),
      temporaryPassword,
    };
  },
);

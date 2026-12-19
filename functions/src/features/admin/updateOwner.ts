import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateOwnerCallableSchema } from '../../../../shared/schemas/auth';
import type { UpdateOwnerResult } from '../../../../shared/types/auth';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireSuperAdmin } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { findAuthUserByEmail, loadOwnerAccount, ownerRef, readOwnerSummary } from './helpers';

export const adminUpdateOwner = defineCallable<unknown, UpdateOwnerResult>(
  'adminUpdateOwner',
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const input = parseInput(updateOwnerCallableSchema, request.data);
    const uid = input.uid;

    const displayName = input.displayName.trim();
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim() === '' ? null : input.phone.trim();

    const account = await loadOwnerAccount(uid);
    const authUser = account.authUser;

    if (!authUser) {
      throw new FunctionError(
        'not-found',
        ERROR_CODES.OWNER_NOT_FOUND,
        'The sign-in account for this owner was not found.',
      );
    }

    const emailChanged = authUser.email !== email;
    if (emailChanged) {
      const conflict = await findAuthUserByEmail(email);
      if (conflict && conflict.uid !== uid) {
        throw new FunctionError(
          'already-exists',
          ERROR_CODES.OWNER_EMAIL_IN_USE,
          'An account already uses this email address.',
        );
      }

      await auth.updateUser(uid, { displayName, email });
    } else {
      await auth.updateUser(uid, { displayName });
    }

    const pgRefs = (await db.collection('pgs').where('ownerId', '==', uid).get()).docs.map(
      (item) => item.ref,
    );

    await db.runTransaction(async (transaction) => {
      const ownerSnapshot = await transaction.get(ownerRef(uid));
      const ownerData = ownerSnapshot.data();

      if (!ownerSnapshot.exists || !ownerData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.OWNER_NOT_FOUND,
          'This owner account no longer exists.',
        );
      }
      if (ownerData.role !== 'pg_owner') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.OWNER_TARGET_INVALID,
          'This account cannot be managed as a PG Owner.',
        );
      }

      const existingPgRefs = [];
      for (const ref of pgRefs) {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists) {
          existingPgRefs.push(ref);
        }
      }

      const now = FieldValue.serverTimestamp();
      transaction.update(ownerRef(uid), {
        displayName,
        email,
        phone,
        updatedAt: now,
      });

      for (const ref of existingPgRefs) {
        transaction.update(ref, {
          ownerName: displayName,
          ownerEmail: email,
          updatedAt: now,
        });
      }

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'super_admin',
          action: 'owner.update',
          targetType: 'user',
          targetId: uid,
          summary: `Updated PG Owner account for ${email}.`,
          metadata: { emailChanged, pgCount: existingPgRefs.length },
        }),
      );
    });

    return { owner: await readOwnerSummary(uid) };
  },
);

import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { initialPasswordChangeInputSchema } from '../../../../shared/schemas/auth';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireOwnerActor } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { auth, db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

interface IdentityToolkitPayload {
  error?: {
    message?: unknown;
  };
}

function identityErrorMessage(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const message = (payload as IdentityToolkitPayload).error?.message;
  return typeof message === 'string' ? message : null;
}

async function verifyCurrentPassword(email: string, password: string, apiKey: string) {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
  } catch {
    throw new FunctionError(
      'unavailable',
      ERROR_CODES.NETWORK_ERROR,
      'Could not verify the current password. Try again.',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.ok) {
    return;
  }

  const message = identityErrorMessage(payload);

  if (
    message === 'INVALID_LOGIN_CREDENTIALS' ||
    message === 'INVALID_PASSWORD' ||
    message === 'EMAIL_NOT_FOUND' ||
    message === 'INVALID_EMAIL'
  ) {
    throw new FunctionError(
      'invalid-argument',
      ERROR_CODES.INVALID_CURRENT_PASSWORD,
      'The current password is incorrect.',
      { currentPassword: 'The current password is incorrect.' },
    );
  }

  if (message === 'TOO_MANY_ATTEMPTS_TRY_LATER') {
    throw new FunctionError(
      'resource-exhausted',
      ERROR_CODES.TOO_MANY_REQUESTS,
      'Too many attempts. Wait a moment and try again.',
    );
  }

  throw new FunctionError(
    'internal',
    ERROR_CODES.INTERNAL_ERROR,
    'Could not verify the current password. Try again.',
  );
}

/**
 * Completes the forced first-login password change. The current password is
 * verified on the server, then the Admin SDK sets the new password. The
 * mustChangePassword flag is cleared only after the password update succeeds.
 */
export const completeInitialPasswordChange = defineCallable<unknown, { success: true }>(
  'completeInitialPasswordChange',
  async (request) => {
    const actor = await requireOwnerActor(request);

    if (!actor.mustChangePassword) {
      throw new FunctionError(
        'failed-precondition',
        ERROR_CODES.PASSWORD_CHANGE_NOT_REQUIRED,
        'You do not need to change your password.',
      );
    }

    const input = parseInput(initialPasswordChangeInputSchema, request.data);
    const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();

    if (!apiKey) {
      throw new FunctionError(
        'internal',
        ERROR_CODES.CONFIGURATION_ERROR,
        'Password change is not configured on the server.',
      );
    }

    await verifyCurrentPassword(actor.email, input.currentPassword, apiKey);
    await auth.updateUser(actor.uid, { password: input.newPassword });

    await db.runTransaction(async (transaction) => {
      const ref = db.collection('users').doc(actor.uid);
      const snapshot = await transaction.get(ref);
      const data = snapshot.data();

      if (!snapshot.exists || !data) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.PROFILE_NOT_FOUND,
          'Your account profile is missing.',
        );
      }

      if (
        data.role !== 'pg_owner' ||
        data.status !== 'active' ||
        data.mustChangePassword !== true
      ) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.PASSWORD_CHANGE_NOT_REQUIRED,
          'You do not need to change your password.',
        );
      }

      transaction.update(ref, {
        mustChangePassword: false,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'auth.initial_password_changed',
          targetType: 'user',
          targetId: actor.uid,
          summary: 'Owner completed the first-login password change.',
        }),
      );
    });

    return { success: true };
  },
);

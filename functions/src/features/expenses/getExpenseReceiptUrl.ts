import { ERROR_CODES } from '../../../../shared/constants/errors';
import { getExpenseReceiptUrlCallableSchema } from '../../../../shared/schemas/expenses';
import type { ExpenseReceiptUrl } from '../../../../shared/types/expenses';

import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { bucket, db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

const SIGNED_URL_TTL_MS = 5 * 60 * 1000;

export const getExpenseReceiptUrl = defineCallable<unknown, ExpenseReceiptUrl>(
  'getExpenseReceiptUrl',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(getExpenseReceiptUrlCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);

    if (!actor.pgIds.includes(input.pgId)) {
      throw new FunctionError(
        'permission-denied',
        ERROR_CODES.FORBIDDEN,
        'You do not own this PG.',
      );
    }
    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
    });

    const snapshot = await pgRef.collection('expenses').doc(input.expenseId).get();
    const data = snapshot.data();
    if (!snapshot.exists || !data) {
      throw new FunctionError(
        'not-found',
        ERROR_CODES.REQUEST_FAILED,
        'This expense no longer exists.',
      );
    }
    const storagePath =
      typeof data.receiptStoragePath === 'string' ? data.receiptStoragePath : null;
    if (!storagePath) {
      throw new FunctionError(
        'not-found',
        ERROR_CODES.RECEIPT_NOT_FOUND,
        'This expense has no receipt yet.',
      );
    }
    const file = bucket.file(storagePath);
    const [exists] = await file.exists();
    if (!exists) {
      throw new FunctionError(
        'not-found',
        ERROR_CODES.RECEIPT_NOT_FOUND,
        'The receipt file was not found. Upload it again.',
      );
    }

    const expiresAtMs = Date.now() + SIGNED_URL_TTL_MS;
    const [url] = await file.getSignedUrl({
      action: 'read',
      expires: expiresAtMs,
    });
    const fileName = typeof data.receiptFileName === 'string' ? data.receiptFileName : 'receipt';
    return {
      url,
      expiresAt: new Date(expiresAtMs).toISOString(),
      fileName,
    };
  },
);

import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { EXPENSE_RECEIPT_MAX_BYTES } from '../../../../shared/constants/expenses';
import { finalizeExpenseReceiptCallableSchema } from '../../../../shared/schemas/expenses';
import type { ExpenseDetails } from '../../../../shared/types/expenses';
import {
  isExpenseReceiptContentType,
  isExpenseReceiptPathFor,
  sanitizeExpenseReceiptFileName,
} from '../../../../shared/utils/expenseReceipt';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { bucket, db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readExpense } from './helpers';

export const finalizeExpenseReceipt = defineCallable<unknown, ExpenseDetails>(
  'finalizeExpenseReceipt',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(finalizeExpenseReceiptCallableSchema, request.data);

    if (!isExpenseReceiptPathFor(input.storagePath, input.pgId, input.expenseId)) {
      throw new FunctionError(
        'invalid-argument',
        ERROR_CODES.VALIDATION_ERROR,
        'The receipt path is not valid for this expense.',
      );
    }

    const file = bucket.file(input.storagePath);
    const [metadata] = await file.getMetadata();
    const contentType = typeof metadata.contentType === 'string' ? metadata.contentType : '';
    const size = Number(metadata.size ?? 0);
    if (!isExpenseReceiptContentType(contentType)) {
      throw new FunctionError(
        'invalid-argument',
        ERROR_CODES.VALIDATION_ERROR,
        'Use a PDF, JPG, PNG, or WebP file for the receipt.',
      );
    }
    if (!Number.isFinite(size) || size <= 0 || size > EXPENSE_RECEIPT_MAX_BYTES) {
      throw new FunctionError(
        'invalid-argument',
        ERROR_CODES.VALIDATION_ERROR,
        'The receipt must be 5 MB or smaller.',
      );
    }

    const fileName = sanitizeExpenseReceiptFileName(input.fileName, contentType);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const expenseRef = pgRef.collection('expenses').doc(input.expenseId);
    let previousPath: string | null = null;

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const snapshot = await transaction.get(expenseRef);
      const data = snapshot.data();
      if (!snapshot.exists || !data) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.REQUEST_FAILED,
          'This expense no longer exists.',
        );
      }
      if (data.status === 'void') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'A void expense cannot get a receipt.',
        );
      }
      previousPath = typeof data.receiptStoragePath === 'string' ? data.receiptStoragePath : null;

      transaction.update(expenseRef, {
        receiptStoragePath: input.storagePath,
        receiptFileName: fileName,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'expense.receipt.attach',
          targetType: 'expense',
          targetId: input.expenseId,
          pgId: input.pgId,
          summary: 'Attached an expense receipt.',
          metadata: { fileName },
        }),
      );
    });

    if (previousPath && previousPath !== input.storagePath) {
      try {
        await bucket.file(previousPath).delete({ ignoreNotFound: true });
      } catch {
        // The old file is no longer referenced. A failed delete must not undo the new receipt.
      }
    }

    return await readExpense(input.pgId, input.expenseId);
  },
);

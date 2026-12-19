import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { voidExpenseCallableSchema } from '../../../../shared/schemas/expenses';
import type { ExpenseDetails } from '../../../../shared/types/expenses';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readExpense } from './helpers';

export const voidExpense = defineCallable<unknown, ExpenseDetails>(
  'voidExpense',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(voidExpenseCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const expenseRef = pgRef.collection('expenses').doc(input.expenseId);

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
        return;
      }
      const now = FieldValue.serverTimestamp();
      transaction.update(expenseRef, {
        status: 'void',
        voidReason: input.reason,
        voidedAt: now,
        voidedBy: actor.uid,
        updatedAt: now,
      });
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'expense.void',
          targetType: 'expense',
          targetId: input.expenseId,
          pgId: input.pgId,
          summary: `Voided expense: ${input.reason}.`,
          metadata: {},
        }),
      );
    });

    return await readExpense(input.pgId, input.expenseId);
  },
);

import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateExpenseCallableSchema } from '../../../../shared/schemas/expenses';
import type { ExpenseDetails } from '../../../../shared/types/expenses';
import { billingMonthOfDate } from '../../../../shared/utils/date';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readExpense } from './helpers';

export const updateExpense = defineCallable<unknown, ExpenseDetails>(
  'updateExpense',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updateExpenseCallableSchema, request.data);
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
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'A void expense cannot be edited.',
        );
      }
      transaction.update(expenseRef, {
        category: input.category,
        amountPaise: input.amountPaise,
        expenseDate: input.expenseDate,
        billingMonth: billingMonthOfDate(input.expenseDate),
        vendor: input.vendor,
        description: input.description,
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'expense.update',
          targetType: 'expense',
          targetId: input.expenseId,
          pgId: input.pgId,
          summary: `Updated expense ${input.description}.`,
          metadata: { amountPaise: input.amountPaise },
        }),
      );
    });

    return await readExpense(input.pgId, input.expenseId);
  },
);

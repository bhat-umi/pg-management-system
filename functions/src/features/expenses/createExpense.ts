import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { createExpenseCallableSchema } from '../../../../shared/schemas/expenses';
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

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const createExpense = defineCallable<unknown, ExpenseDetails>(
  'createExpense',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(createExpenseCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const expenseId = pgRef.collection('expenses').doc().id;
    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_createExpense_${input.idempotencyKey}`);

    let replayExpenseId: string | null = null;

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const idempotencySnapshot = await transaction.get(idempotencyRef);
      if (idempotencySnapshot.exists) {
        const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
        if (previous?.status === 'completed' && typeof previous.resultRef === 'string') {
          replayExpenseId = previous.resultRef;
          return;
        }
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'This request was already used. Try again with a new request.',
        );
      }

      const now = FieldValue.serverTimestamp();
      transaction.create(pgRef.collection('expenses').doc(expenseId), {
        id: expenseId,
        pgId: input.pgId,
        category: input.category,
        amountPaise: input.amountPaise,
        expenseDate: input.expenseDate,
        billingMonth: billingMonthOfDate(input.expenseDate),
        vendor: input.vendor,
        description: input.description,
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo,
        receiptStoragePath: null,
        receiptFileName: null,
        status: 'active',
        voidReason: null,
        voidedAt: null,
        voidedBy: null,
        createdAt: now,
        updatedAt: now,
        createdBy: actor.uid,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'expense.create',
          targetType: 'expense',
          targetId: expenseId,
          pgId: input.pgId,
          summary: `Added expense ${input.description}.`,
          metadata: { amountPaise: input.amountPaise, category: input.category },
        }),
      );

      transaction.create(idempotencyRef, {
        uid: actor.uid,
        operation: 'createExpense',
        clientKey: input.idempotencyKey,
        status: 'completed',
        resultRef: expenseId,
        resultSummary: { expenseId },
        createdAt: now,
        expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
      });
    });

    return await readExpense(input.pgId, replayExpenseId ?? expenseId);
  },
);

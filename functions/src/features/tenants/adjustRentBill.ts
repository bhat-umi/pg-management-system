import { randomUUID } from 'node:crypto';

import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { adjustRentBillCallableSchema } from '../../../../shared/schemas/billing';
import type { AdjustRentBillResult, BillAdjustment } from '../../../../shared/types/billing';
import { deriveBillStatus } from '../../../../shared/utils/billing';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readBill } from './helpers';

export const adjustRentBill = defineCallable<unknown, AdjustRentBillResult>(
  'adjustRentBill',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(adjustRentBillCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const billRef = pgRef.collection('rentBills').doc(input.billId);

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const billSnapshot = await transaction.get(billRef);
      const billData: Record<string, unknown> | undefined = billSnapshot.data();
      if (!billSnapshot.exists || !billData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.BILL_NOT_FOUND,
          'This bill no longer exists.',
        );
      }
      if (billData.status === 'void') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.BILL_NOT_PAYABLE,
          'A void bill cannot be adjusted.',
        );
      }

      const tenantId = typeof billData.tenantId === 'string' ? billData.tenantId : '';
      const tenantRef = pgRef.collection('tenants').doc(tenantId);
      const tenantSnapshot = await transaction.get(tenantRef);
      const tenantData: Record<string, unknown> | undefined = tenantSnapshot.data();
      if (!tenantSnapshot.exists || !tenantData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.TENANT_NOT_FOUND,
          'This tenant no longer exists.',
        );
      }

      const baseRent = typeof billData.baseRentPaise === 'number' ? billData.baseRentPaise : 0;
      const oldAdjustments = Array.isArray(billData.adjustments)
        ? (billData.adjustments as unknown[])
        : [];
      const adjustmentSum = oldAdjustments.reduce<number>((sum, entry) => {
        const item =
          typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : {};
        return sum + (typeof item.amountPaise === 'number' ? item.amountPaise : 0);
      }, 0);
      const oldDue = typeof billData.amountDuePaise === 'number' ? billData.amountDuePaise : 0;
      const oldPaid = typeof billData.amountPaidPaise === 'number' ? billData.amountPaidPaise : 0;
      const oldBalance =
        typeof billData.balancePaise === 'number' ? billData.balancePaise : oldDue - oldPaid;
      const newDue = baseRent + adjustmentSum + input.amountPaise;

      if (newDue < 0 || newDue < oldPaid) {
        throw new FunctionError(
          'invalid-argument',
          ERROR_CODES.ADJUSTMENT_INVALID,
          'The adjustment would make the bill less than the amount already paid.',
          { amountRupees: 'The adjustment would make the bill less than the amount already paid.' },
        );
      }

      const newBalance = newDue - oldPaid;
      const newStatus = deriveBillStatus(newDue, oldPaid, false);
      const nowTs = Timestamp.now();
      const serverNow = FieldValue.serverTimestamp();
      const newAdjustment: BillAdjustment = {
        id: randomUUID(),
        label: input.label,
        amountPaise: input.amountPaise,
        reason: input.reason,
        createdAt: nowTs.toDate().toISOString(),
        createdBy: actor.uid,
      };

      transaction.update(billRef, {
        adjustments: [...oldAdjustments, { ...newAdjustment, createdAt: nowTs }],
        amountDuePaise: newDue,
        balancePaise: newBalance,
        status: newStatus,
        paidAt: newBalance === 0 && oldPaid > 0 ? (billData.paidAt ?? serverNow) : null,
        updatedAt: serverNow,
      });

      const oldOutstanding =
        typeof tenantData.outstandingPaise === 'number' ? tenantData.outstandingPaise : 0;
      const newOutstanding = Math.max(0, oldOutstanding + (newBalance - oldBalance));
      transaction.update(tenantRef, {
        outstandingPaise: newOutstanding,
        hasDues: newOutstanding > 0,
        updatedAt: serverNow,
      });

      const duesDelta =
        oldOutstanding <= 0 && newOutstanding > 0
          ? 1
          : oldOutstanding > 0 && newOutstanding <= 0
            ? -1
            : 0;
      const delta = newBalance - oldBalance;
      transaction.update(pgRef, {
        'counts.outstandingRentPaise': FieldValue.increment(delta),
        'counts.tenantsWithDues': FieldValue.increment(duesDelta),
        updatedAt: serverNow,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'bill.adjust',
          targetType: 'rentBill',
          targetId: input.billId,
          pgId: input.pgId,
          summary: `Adjusted bill for ${input.label}.`,
          metadata: {
            amountPaise: input.amountPaise,
            billingMonth: typeof billData.billingMonth === 'string' ? billData.billingMonth : '',
          },
        }),
      );
    });

    return { bill: await readBill(input.pgId, input.billId) };
  },
);

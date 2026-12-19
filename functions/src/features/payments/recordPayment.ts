import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { recordPaymentCallableSchema } from '../../../../shared/schemas/payment';
import type { RecordPaymentResult } from '../../../../shared/types/billing';
import { deriveBillStatus, receiptCounterName } from '../../../../shared/utils/billing';
import { monthInTimezone, receiptNumberForMonth } from '../../../../shared/utils/date';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate, readSettings } from '../pg/helpers';
import { readBill } from '../tenants/helpers';

import { readPayment, readReceipt } from './helpers';

const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const recordPayment = defineCallable<unknown, RecordPaymentResult>(
  'recordPayment',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(recordPaymentCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const paymentId = pgRef.collection('payments').doc().id;
    const receiptId = paymentId;
    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_recordPayment_${input.idempotencyKey}`);
    let replayPaymentId: string | null = null;

    await db.runTransaction(async (transaction) => {
      const pgData = await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const idempotencySnapshot = await transaction.get(idempotencyRef);

      if (idempotencySnapshot.exists) {
        const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
        if (previous?.status === 'completed' && typeof previous.resultRef === 'string') {
          replayPaymentId = previous.resultRef;
          return;
        }
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'This request was already used. Try again with a new request.',
        );
      }

      const billRef = pgRef.collection('rentBills').doc(input.billId);
      const billSnapshot = await transaction.get(billRef);
      const billData: Record<string, unknown> | undefined = billSnapshot.data();
      if (!billSnapshot.exists || !billData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.BILL_NOT_FOUND,
          'This bill no longer exists.',
        );
      }

      const billStatus = billData.status;
      const balance =
        typeof billData.balancePaise === 'number'
          ? billData.balancePaise
          : Number(billData.amountDuePaise ?? 0) - Number(billData.amountPaidPaise ?? 0);
      if (
        billStatus === 'paid' ||
        billStatus === 'void' ||
        billStatus === 'waived' ||
        balance <= 0
      ) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.BILL_NOT_PAYABLE,
          'This bill has no balance to pay.',
        );
      }
      if (input.amountPaise > balance) {
        throw new FunctionError(
          'invalid-argument',
          ERROR_CODES.PAYMENT_EXCEEDS_BALANCE,
          'Payment cannot be more than the bill balance.',
          {
            amountRupees: 'Payment cannot be more than the bill balance.',
          },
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

      const settings = readSettings(pgData.settings);
      const collectedMonth = monthInTimezone(new Date(), settings.timezone);
      const counterName = receiptCounterName(collectedMonth);
      const counterRef = pgRef.collection('counters').doc(counterName);
      const counterSnapshot = await transaction.get(counterRef);

      const due = typeof billData.amountDuePaise === 'number' ? billData.amountDuePaise : 0;
      const oldPaid = typeof billData.amountPaidPaise === 'number' ? billData.amountPaidPaise : 0;
      const newPaid = oldPaid + input.amountPaise;
      const newBalance = due - newPaid;
      const newStatus = deriveBillStatus(due, newPaid, false);
      const sequence =
        (typeof counterSnapshot.data()?.value === 'number'
          ? Number(counterSnapshot.data()?.value)
          : 0) + 1;
      const receiptNumber = receiptNumberForMonth(collectedMonth, sequence);
      const nowTs = Timestamp.now();
      const now = FieldValue.serverTimestamp();
      const tenantName = typeof billData.tenantName === 'string' ? billData.tenantName : '';

      transaction.create(pgRef.collection('payments').doc(paymentId), {
        id: paymentId,
        pgId: input.pgId,
        tenantId,
        tenantName,
        billId: input.billId,
        billingMonth: billData.billingMonth,
        kind: 'payment',
        amountPaise: input.amountPaise,
        method: input.method,
        paidAt: nowTs,
        collectedMonth,
        referenceNo: input.referenceNo,
        notes: input.notes,
        status: 'completed',
        reversalOfPaymentId: null,
        reversedByPaymentId: null,
        receiptId,
        recordedBy: actor.uid,
        createdAt: now,
        updatedAt: now,
      });

      transaction.create(pgRef.collection('receipts').doc(receiptId), {
        id: receiptId,
        pgId: input.pgId,
        paymentId,
        kind: 'receipt',
        receiptNumber,
        tenantId,
        tenantName,
        billingMonth: billData.billingMonth,
        amountPaise: input.amountPaise,
        status: 'generated',
        storagePath: null,
        fileName: `${receiptNumber}.pdf`,
        error: null,
        generatedAt: now,
        createdAt: now,
        updatedAt: now,
        createdBy: actor.uid,
      });

      transaction.update(billRef, {
        amountPaidPaise: newPaid,
        balancePaise: newBalance,
        status: newStatus,
        lastPaymentAt: nowTs,
        paidAt: newBalance === 0 ? (billData.paidAt ?? nowTs) : null,
        updatedAt: now,
      });

      const oldOutstanding =
        typeof tenantData.outstandingPaise === 'number' ? tenantData.outstandingPaise : 0;
      const newOutstanding = Math.max(0, oldOutstanding - input.amountPaise);
      transaction.update(tenantRef, {
        outstandingPaise: newOutstanding,
        hasDues: newOutstanding > 0,
        lastPayment: {
          paymentId,
          paidAt: nowTs,
          amountPaise: input.amountPaise,
          method: input.method,
          billingMonth: billData.billingMonth,
        },
        updatedAt: now,
      });

      const duesDelta = oldOutstanding > 0 && newOutstanding <= 0 ? -1 : 0;
      transaction.update(pgRef, {
        'counts.outstandingRentPaise': FieldValue.increment(-input.amountPaise),
        ...(duesDelta !== 0 ? { 'counts.tenantsWithDues': FieldValue.increment(duesDelta) } : {}),
        updatedAt: now,
      });

      transaction.set(
        counterRef,
        { id: counterName, pgId: input.pgId, value: sequence, updatedAt: now },
        { merge: true },
      );

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'payment.record',
          targetType: 'payment',
          targetId: paymentId,
          pgId: input.pgId,
          summary: `Recorded payment for ${tenantName}.`,
          metadata: { amountPaise: input.amountPaise, method: input.method, billId: input.billId },
        }),
      );

      transaction.create(idempotencyRef, {
        uid: actor.uid,
        operation: 'recordPayment',
        clientKey: input.idempotencyKey,
        status: 'completed',
        resultRef: paymentId,
        resultSummary: { paymentId, receiptId },
        createdAt: now,
        expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
      });
    });

    const finalPayment = await readPayment(input.pgId, replayPaymentId ?? paymentId);
    const [receipt, bill] = await Promise.all([
      readReceipt(input.pgId, receiptId),
      readBill(input.pgId, replayPaymentId ? finalPayment.billId : input.billId),
    ]);
    return { payment: finalPayment, receipt, bill };
  },
);

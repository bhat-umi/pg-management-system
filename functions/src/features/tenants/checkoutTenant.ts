import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { checkoutTenantCallableSchema } from '../../../../shared/schemas/billing';
import type { CheckoutTenantResult } from '../../../../shared/types/billing';
import { deriveBillStatus, receiptCounterName } from '../../../../shared/utils/billing';
import { monthInTimezone, receiptNumberForMonth } from '../../../../shared/utils/date';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate, readSettings } from '../pg/helpers';

import { readCheckout, readTenant } from './helpers';

export const checkoutTenant = defineCallable<unknown, CheckoutTenantResult>(
  'checkoutTenant',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(checkoutTenantCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const tenantRef = pgRef.collection('tenants').doc(input.tenantId);
    const checkoutId = pgRef.collection('checkouts').doc().id;
    const checkoutRef = pgRef.collection('checkouts').doc(checkoutId);

    await db.runTransaction(async (transaction) => {
      const pgData = await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const settings = readSettings(pgData.settings);
      const tenantSnapshot = await transaction.get(tenantRef);
      const tenantData: Record<string, unknown> | undefined = tenantSnapshot.data();
      if (!tenantSnapshot.exists || !tenantData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.TENANT_NOT_FOUND,
          'This tenant no longer exists.',
        );
      }
      if (tenantData.status !== 'active') {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.TENANT_NOT_ACTIVE,
          'This tenant is already checked out.',
        );
      }

      const assignmentRaw = tenantData.currentAssignment;
      const assignment =
        typeof assignmentRaw === 'object' && assignmentRaw !== null
          ? (assignmentRaw as Record<string, unknown>)
          : null;
      const bedId = typeof assignment?.bedId === 'string' ? assignment.bedId : '';
      const floorId = typeof assignment?.floorId === 'string' ? assignment.floorId : '';
      const roomId = typeof assignment?.roomId === 'string' ? assignment.roomId : '';
      const bedRef = pgRef.collection('beds').doc(bedId);
      const floorRef = pgRef.collection('floors').doc(floorId);
      const roomRef = pgRef.collection('rooms').doc(roomId);
      const bedSnapshot = await transaction.get(bedRef);
      const floorSnapshot = await transaction.get(floorRef);
      const roomSnapshot = roomId === '' ? null : await transaction.get(roomRef);
      if (!assignment || !bedSnapshot.exists || !floorSnapshot.exists || !roomSnapshot?.exists) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.CHECKOUT_INVALID,
          'The tenant bed, room, or floor is missing.',
        );
      }

      const billsSnapshot = await transaction.get(
        pgRef.collection('rentBills').where('tenantId', '==', input.tenantId),
      );
      const openBills = billsSnapshot.docs
        .filter((doc) => {
          const bill = doc.data();
          return (
            (bill.status === 'unpaid' || bill.status === 'partial') &&
            typeof bill.balancePaise === 'number' &&
            bill.balancePaise > 0
          );
        })
        .sort((left, right) =>
          String(left.data().billingMonth).localeCompare(String(right.data().billingMonth)),
        );

      const collectedMonth = monthInTimezone(new Date(), settings.timezone);
      const counterName = receiptCounterName(collectedMonth);
      const counterRef = pgRef.collection('counters').doc(counterName);
      const counterSnapshot = await transaction.get(counterRef);

      const outstandingRent = openBills.reduce(
        (sum, doc) => sum + Number(doc.data().balancePaise ?? 0),
        0,
      );
      const depositHeld =
        typeof tenantData.depositReceivedPaise === 'number' ? tenantData.depositReceivedPaise : 0;
      const deductionsTotal = input.deductions.reduce((sum, item) => sum + item.amountPaise, 0);
      const refundable = depositHeld - input.rentPaidFromDepositPaise - deductionsTotal;

      if (input.rentPaidFromDepositPaise > depositHeld) {
        throw new FunctionError(
          'invalid-argument',
          ERROR_CODES.CHECKOUT_INVALID,
          'Deposit used for rent cannot be more than the deposit held.',
          {
            rentPaidFromDepositRupees: 'Cannot be more than the deposit held.',
          },
        );
      }
      if (input.rentPaidFromDepositPaise > outstandingRent) {
        throw new FunctionError(
          'invalid-argument',
          ERROR_CODES.CHECKOUT_INVALID,
          'Deposit used for rent cannot be more than the unpaid rent.',
          {
            rentPaidFromDepositRupees: 'Cannot be more than the unpaid rent.',
          },
        );
      }
      if (refundable < 0) {
        throw new FunctionError(
          'invalid-argument',
          ERROR_CODES.CHECKOUT_INVALID,
          'Deductions and rent used cannot be more than the deposit held.',
          {
            deductionRupees: 'Deductions and rent used cannot be more than the deposit held.',
          },
        );
      }
      if (refundable > 0 && !input.refundMethod) {
        throw new FunctionError(
          'invalid-argument',
          ERROR_CODES.CHECKOUT_INVALID,
          'Choose how the refund is paid.',
          {
            refundMethod: 'Choose how the refund is paid.',
          },
        );
      }

      const nowTs = Timestamp.now();
      const now = FieldValue.serverTimestamp();
      const tenantName = typeof tenantData.fullName === 'string' ? tenantData.fullName : '';
      const paymentIds: string[] = [];
      let remaining = input.rentPaidFromDepositPaise;
      let sequence =
        typeof counterSnapshot.data()?.value === 'number'
          ? Number(counterSnapshot.data()?.value)
          : 0;
      const startingSequence = sequence;

      for (const billDoc of openBills) {
        if (remaining <= 0) break;
        const bill: Record<string, unknown> = billDoc.data();
        const billingMonth = typeof bill.billingMonth === 'string' ? bill.billingMonth : '';
        const due = Number(bill.amountDuePaise ?? 0);
        const oldPaid = Number(bill.amountPaidPaise ?? 0);
        const balance = Number(bill.balancePaise ?? 0);
        const allocation = Math.min(remaining, balance);
        if (allocation <= 0) continue;

        const paymentRef = pgRef.collection('payments').doc();
        const paymentId = paymentRef.id;
        paymentIds.push(paymentId);
        sequence += 1;
        const receiptNumber = receiptNumberForMonth(collectedMonth, sequence);
        const newPaid = oldPaid + allocation;
        const newBalance = due - newPaid;
        const newStatus = deriveBillStatus(due, newPaid, false);

        transaction.create(paymentRef, {
          id: paymentId,
          pgId: input.pgId,
          tenantId: input.tenantId,
          tenantName,
          billId: billDoc.id,
          billingMonth,
          kind: 'payment',
          amountPaise: allocation,
          method: 'deposit_adjustment',
          paidAt: nowTs,
          collectedMonth,
          referenceNo: null,
          notes: 'Rent settled from deposit at checkout.',
          status: 'completed',
          reversalOfPaymentId: null,
          reversedByPaymentId: null,
          receiptId: paymentId,
          recordedBy: actor.uid,
          createdAt: now,
          updatedAt: now,
        });

        transaction.create(pgRef.collection('receipts').doc(paymentId), {
          id: paymentId,
          pgId: input.pgId,
          paymentId,
          kind: 'receipt',
          receiptNumber,
          tenantId: input.tenantId,
          tenantName,
          billingMonth,
          amountPaise: allocation,
          status: 'generated',
          storagePath: null,
          fileName: `${receiptNumber}.pdf`,
          error: null,
          generatedAt: now,
          createdAt: now,
          updatedAt: now,
          createdBy: actor.uid,
        });

        transaction.update(billDoc.ref, {
          amountPaidPaise: newPaid,
          balancePaise: newBalance,
          status: newStatus,
          lastPaymentAt: nowTs,
          paidAt: newBalance === 0 ? (bill.paidAt ?? nowTs) : null,
          updatedAt: now,
        });
        remaining -= allocation;
      }

      if (paymentIds.length > 0 && sequence > startingSequence) {
        transaction.set(
          counterRef,
          { id: counterName, pgId: input.pgId, value: sequence, updatedAt: now },
          { merge: true },
        );
      }

      const oldOutstanding =
        typeof tenantData.outstandingPaise === 'number' ? tenantData.outstandingPaise : 0;
      const newOutstanding = Math.max(0, oldOutstanding - input.rentPaidFromDepositPaise);

      transaction.update(tenantRef, {
        status: 'checked_out',
        currentAssignment: null,
        outstandingPaise: newOutstanding,
        hasDues: newOutstanding > 0,
        checkedOutAt: nowTs,
        lastCheckoutId: checkoutId,
        updatedAt: now,
      });

      transaction.update(bedRef, {
        status: 'vacant',
        currentTenantId: null,
        currentTenantName: null,
        occupiedAt: null,
        updatedAt: now,
      });

      transaction.update(roomRef, {
        occupiedBeds: FieldValue.increment(-1),
        vacantBeds: FieldValue.increment(1),
        updatedAt: now,
      });

      transaction.update(floorRef, {
        occupiedBeds: FieldValue.increment(-1),
        vacantBeds: FieldValue.increment(1),
        updatedAt: now,
      });

      const duesDelta = oldOutstanding > 0 && newOutstanding <= 0 ? -1 : 0;
      transaction.update(pgRef, {
        'counts.occupiedBeds': FieldValue.increment(-1),
        'counts.vacantBeds': FieldValue.increment(1),
        'counts.activeTenants': FieldValue.increment(-1),
        'counts.tenantsWithDues': FieldValue.increment(duesDelta),
        'counts.outstandingRentPaise': FieldValue.increment(-input.rentPaidFromDepositPaise),
        updatedAt: now,
      });

      transaction.create(checkoutRef, {
        id: checkoutId,
        pgId: input.pgId,
        tenantId: input.tenantId,
        tenantName,
        assignment: {
          floorId,
          floorNumber: typeof assignment.floorNumber === 'number' ? assignment.floorNumber : 0,
          roomId: typeof assignment.roomId === 'string' ? assignment.roomId : '',
          roomNumber: typeof assignment.roomNumber === 'string' ? assignment.roomNumber : '',
          bedId,
          bedLabel: typeof assignment.bedLabel === 'string' ? assignment.bedLabel : 'Bed',
        },
        joiningDate: typeof tenantData.joiningDate === 'string' ? tenantData.joiningDate : '',
        checkoutDate: input.checkoutDate,
        depositHeldPaise: depositHeld,
        outstandingRentPaise: outstandingRent,
        rentPaidFromDepositPaise: input.rentPaidFromDepositPaise,
        paymentIds,
        deductions: input.deductions,
        deductionsTotalPaise: deductionsTotal,
        refundablePaise: refundable,
        refundMethod: refundable > 0 ? input.refundMethod : null,
        refundReference: input.refundReference,
        status: 'completed',
        completedAt: nowTs,
        completedBy: actor.uid,
        createdAt: now,
        updatedAt: now,
        createdBy: actor.uid,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'tenant.checkout',
          targetType: 'tenant',
          targetId: input.tenantId,
          pgId: input.pgId,
          summary: `Checked out tenant ${tenantName}.`,
          metadata: {
            refundablePaise: refundable,
            rentPaidFromDepositPaise: input.rentPaidFromDepositPaise,
          },
        }),
      );
    });

    return {
      tenant: await readTenant(input.pgId, input.tenantId),
      checkout: await readCheckout(input.pgId, checkoutId),
    };
  },
);

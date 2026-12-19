import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { createTenantCallableSchema } from '../../../../shared/schemas/billing';
import type { CreateTenantResult } from '../../../../shared/types/billing';
import { dueDateForBillingMonth, monthInTimezone } from '../../../../shared/utils/date';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate, readSettings } from '../pg/helpers';

import { readBill, readTenant } from './helpers';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const createTenant = defineCallable<unknown, CreateTenantResult>(
  'createTenant',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(createTenantCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const tenantId = pgRef.collection('tenants').doc().id;
    const tenantRef = pgRef.collection('tenants').doc(tenantId);
    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_createTenant_${input.idempotencyKey}`);

    let replayTenantId: string | null = null;
    let replayBillId: string | null = null;
    let createdBillId: string | null = null;

    await db.runTransaction(async (transaction) => {
      const pgData = await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const idempotencySnapshot = await transaction.get(idempotencyRef);

      if (idempotencySnapshot.exists) {
        const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
        const summary =
          typeof previous?.resultSummary === 'object' && previous.resultSummary !== null
            ? (previous.resultSummary as Record<string, unknown>)
            : {};
        if (
          previous?.status === 'completed' &&
          typeof previous.resultRef === 'string' &&
          typeof summary.billId === 'string'
        ) {
          replayTenantId = previous.resultRef;
          replayBillId = summary.billId;
          return;
        }
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'This request was already used. Try again with a new request.',
        );
      }

      const bedRef = pgRef.collection('beds').doc(input.bedId);
      const bedSnapshot = await transaction.get(bedRef);
      const bedData: Record<string, unknown> | undefined = bedSnapshot.data();
      if (
        !bedSnapshot.exists ||
        !bedData ||
        bedData.status !== 'vacant' ||
        bedData.currentTenantId !== null
      ) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.BED_NOT_AVAILABLE,
          'This bed is no longer vacant. Choose another bed.',
          { bedId: 'This bed is no longer vacant. Choose another bed.' },
        );
      }

      const roomId = typeof bedData.roomId === 'string' ? bedData.roomId : '';
      const floorId = typeof bedData.floorId === 'string' ? bedData.floorId : '';
      const roomRef = pgRef.collection('rooms').doc(roomId);
      const floorRef = pgRef.collection('floors').doc(floorId);
      const roomSnapshot = await transaction.get(roomRef);
      const floorSnapshot = await transaction.get(floorRef);
      const roomData: Record<string, unknown> | undefined = roomSnapshot.data();
      const floorData: Record<string, unknown> | undefined = floorSnapshot.data();
      const baseRentPaise =
        typeof roomData?.rentPerBedPaise === 'number' ? roomData.rentPerBedPaise : 0;

      if (
        !roomSnapshot.exists ||
        !roomData ||
        !floorSnapshot.exists ||
        !floorData ||
        roomData.floorId !== floorId ||
        typeof roomData.roomNumber !== 'string' ||
        baseRentPaise <= 0
      ) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.FLOOR_NOT_FOUND,
          'The room for this bed is not valid.',
        );
      }

      const settings = readSettings(pgData.settings);
      const now = FieldValue.serverTimestamp();
      const billingMonth = monthInTimezone(new Date(), settings.timezone);
      const billId = `${tenantId}_${billingMonth}`;
      const billRef = pgRef.collection('rentBills').doc(billId);
      const roomNumber = roomData.roomNumber;
      const floorNumber = typeof bedData.floorNumber === 'number' ? bedData.floorNumber : 0;
      const bedLabel = typeof bedData.label === 'string' ? bedData.label : 'Bed';
      const dueDate = dueDateForBillingMonth(billingMonth, settings.rentDueDay);
      createdBillId = billId;

      transaction.create(tenantRef, {
        id: tenantId,
        pgId: input.pgId,
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        emergencyContact: input.emergencyContact,
        photoPath: null,
        joiningDate: input.joiningDate,
        depositReceivedPaise: input.depositReceivedPaise,
        status: 'active',
        currentAssignment: {
          floorId,
          floorNumber,
          roomId,
          roomNumber,
          bedId: input.bedId,
          bedLabel,
        },
        outstandingPaise: baseRentPaise,
        hasDues: true,
        lastPayment: null,
        checkedOutAt: null,
        lastCheckoutId: null,
        createdAt: now,
        updatedAt: now,
        createdBy: actor.uid,
      });

      transaction.update(bedRef, {
        status: 'occupied',
        currentTenantId: tenantId,
        currentTenantName: input.fullName,
        occupiedAt: now,
        updatedAt: now,
      });

      transaction.update(roomRef, {
        occupiedBeds: FieldValue.increment(1),
        vacantBeds: FieldValue.increment(-1),
        updatedAt: now,
      });

      transaction.update(floorRef, {
        occupiedBeds: FieldValue.increment(1),
        vacantBeds: FieldValue.increment(-1),
        updatedAt: now,
      });

      transaction.update(pgRef, {
        'counts.occupiedBeds': FieldValue.increment(1),
        'counts.vacantBeds': FieldValue.increment(-1),
        'counts.activeTenants': FieldValue.increment(1),
        'counts.tenantsWithDues': FieldValue.increment(1),
        'counts.outstandingRentPaise': FieldValue.increment(baseRentPaise),
        updatedAt: now,
      });

      transaction.create(billRef, {
        id: billId,
        pgId: input.pgId,
        tenantId,
        tenantName: input.fullName,
        floorId,
        floorNumber,
        roomId,
        roomNumber,
        bedId: input.bedId,
        bedLabel,
        billingMonth,
        dueDate,
        baseRentPaise,
        adjustments: [],
        amountDuePaise: baseRentPaise,
        amountPaidPaise: 0,
        balancePaise: baseRentPaise,
        status: 'unpaid',
        lastPaymentAt: null,
        paidAt: null,
        reminderCount: 0,
        lastReminderAt: null,
        lastReminderChannel: null,
        generatedBy: actor.uid,
        createdAt: now,
        updatedAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'tenant.create',
          targetType: 'tenant',
          targetId: tenantId,
          pgId: input.pgId,
          summary: `Added tenant ${input.fullName}.`,
          metadata: { bedId: input.bedId, baseRentPaise, billingMonth },
        }),
      );

      transaction.create(idempotencyRef, {
        uid: actor.uid,
        operation: 'createTenant',
        clientKey: input.idempotencyKey,
        status: 'completed',
        resultRef: tenantId,
        resultSummary: { tenantId, billId },
        createdAt: now,
        expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
      });
    });

    const finalTenantId = replayTenantId ?? tenantId;
    const finalBillId = replayBillId ?? createdBillId;
    if (!finalBillId) {
      throw new FunctionError(
        'internal',
        ERROR_CODES.INTERNAL_ERROR,
        'Could not read the new bill.',
      );
    }
    const tenant = await readTenant(input.pgId, finalTenantId);
    const bill = await readBill(input.pgId, finalBillId);
    return { tenant, bill };
  },
);

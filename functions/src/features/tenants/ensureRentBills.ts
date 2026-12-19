import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { ensureRentBillsCallableSchema } from '../../../../shared/schemas/billing';
import type { EnsureRentBillsResult } from '../../../../shared/types/billing';
import { dueDateForBillingMonth } from '../../../../shared/utils/date';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate, readSettings } from '../pg/helpers';

import { readBill } from './helpers';

export const ensureRentBills = defineCallable<unknown, EnsureRentBillsResult>(
  'ensureRentBills',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(ensureRentBillsCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);

    let createdBillIds: string[] = [];

    await db.runTransaction(async (transaction) => {
      const pgData = await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const settings = readSettings(pgData.settings);
      const tenantsSnapshot = await transaction.get(
        pgRef.collection('tenants').where('status', '==', 'active'),
      );
      const existingBillsSnapshot = await transaction.get(
        pgRef.collection('rentBills').where('billingMonth', '==', input.billingMonth),
      );
      const existingIds = new Set(existingBillsSnapshot.docs.map((doc) => doc.id));

      const candidates: {
        tenantId: string;
        tenant: Record<string, unknown>;
        roomId: string;
        floorId: string;
        floorNumber: number;
        roomNumber: string;
        bedId: string;
        bedLabel: string;
        joiningDate: string;
      }[] = [];

      for (const doc of tenantsSnapshot.docs) {
        const tenant: Record<string, unknown> = doc.data();
        const assignment: unknown = tenant.currentAssignment;
        if (
          typeof assignment !== 'object' ||
          assignment === null ||
          typeof (assignment as Record<string, unknown>).roomId !== 'string'
        ) {
          continue;
        }
        const joiningDate = typeof tenant.joiningDate === 'string' ? tenant.joiningDate : '';
        if (joiningDate.slice(0, 7) > input.billingMonth) {
          continue;
        }
        if (existingIds.has(`${doc.id}_${input.billingMonth}`)) {
          continue;
        }
        const a = assignment as Record<string, unknown>;
        candidates.push({
          tenantId: doc.id,
          tenant,
          roomId: a.roomId as string,
          floorId: typeof a.floorId === 'string' ? a.floorId : '',
          floorNumber: typeof a.floorNumber === 'number' ? a.floorNumber : 0,
          roomNumber: typeof a.roomNumber === 'string' ? a.roomNumber : '',
          bedId: typeof a.bedId === 'string' ? a.bedId : '',
          bedLabel: typeof a.bedLabel === 'string' ? a.bedLabel : 'Bed',
          joiningDate,
        });
      }

      const roomIds = Array.from(new Set(candidates.map((item) => item.roomId)));
      const rooms = new Map<string, Record<string, unknown>>();
      for (const roomId of roomIds) {
        const snapshot = await transaction.get(pgRef.collection('rooms').doc(roomId));
        if (snapshot.exists) {
          rooms.set(roomId, snapshot.data() ?? {});
        }
      }

      const now = FieldValue.serverTimestamp();
      const dueDate = dueDateForBillingMonth(input.billingMonth, settings.rentDueDay);
      let totalOutstandingDelta = 0;
      let duesTenantDelta = 0;
      const newIds: string[] = [];

      for (const candidate of candidates) {
        const room = rooms.get(candidate.roomId);
        const baseRentPaise =
          room && typeof room.rentPerBedPaise === 'number' ? room.rentPerBedPaise : 0;
        if (!room || baseRentPaise <= 0) {
          throw new FunctionError(
            'failed-precondition',
            ERROR_CODES.ROOM_NOT_FOUND,
            'A tenant room is missing. Repair the room before generating bills.',
          );
        }

        const billId = `${candidate.tenantId}_${input.billingMonth}`;
        newIds.push(billId);
        const oldOutstanding =
          typeof candidate.tenant.outstandingPaise === 'number'
            ? candidate.tenant.outstandingPaise
            : 0;
        const newOutstanding = oldOutstanding + baseRentPaise;

        transaction.create(pgRef.collection('rentBills').doc(billId), {
          id: billId,
          pgId: input.pgId,
          tenantId: candidate.tenantId,
          tenantName:
            typeof candidate.tenant.fullName === 'string' ? candidate.tenant.fullName : '',
          floorId: candidate.floorId,
          floorNumber: candidate.floorNumber,
          roomId: candidate.roomId,
          roomNumber: typeof room.roomNumber === 'string' ? room.roomNumber : candidate.roomNumber,
          bedId: candidate.bedId,
          bedLabel: candidate.bedLabel,
          billingMonth: input.billingMonth,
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

        transaction.update(pgRef.collection('tenants').doc(candidate.tenantId), {
          outstandingPaise: newOutstanding,
          hasDues: newOutstanding > 0,
          updatedAt: now,
        });

        totalOutstandingDelta += baseRentPaise;
        if (oldOutstanding <= 0 && newOutstanding > 0) {
          duesTenantDelta += 1;
        }
      }

      if (newIds.length > 0) {
        transaction.update(pgRef, {
          'counts.outstandingRentPaise': FieldValue.increment(totalOutstandingDelta),
          'counts.tenantsWithDues': FieldValue.increment(duesTenantDelta),
          updatedAt: now,
        });
        transaction.create(
          newAuditRef(),
          createAuditData({
            actorUid: actor.uid,
            actorRole: 'pg_owner',
            action: 'bills.generate',
            targetType: 'pg',
            targetId: input.pgId,
            pgId: input.pgId,
            summary: `Generated ${newIds.length} bills for ${input.billingMonth}.`,
            metadata: { billingMonth: input.billingMonth, created: newIds.length },
          }),
        );
      }

      createdBillIds = newIds;
    });

    const bills = await Promise.all(createdBillIds.map((billId) => readBill(input.pgId, billId)));
    return { created: createdBillIds.length, bills };
  },
);

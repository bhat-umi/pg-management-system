import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { createComplaintCallableSchema } from '../../../../shared/schemas/complaints';
import type { ComplaintDetails } from '../../../../shared/types/complaints';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readComplaint } from './helpers';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const createComplaint = defineCallable<unknown, ComplaintDetails>(
  'createComplaint',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(createComplaintCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const complaintId = pgRef.collection('complaints').doc().id;
    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_createComplaint_${input.idempotencyKey}`);

    let replayComplaintId: string | null = null;

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const idempotencySnapshot = await transaction.get(idempotencyRef);
      if (idempotencySnapshot.exists) {
        const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
        if (previous?.status === 'completed' && typeof previous.resultRef === 'string') {
          replayComplaintId = previous.resultRef;
          return;
        }
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'This request was already used. Try again with a new request.',
        );
      }

      let tenantName: string | null = null;
      let floorId: string | null = input.floorId;
      let floorNumber: number | null = null;
      let roomId: string | null = input.roomId;
      let roomNumber: string | null = null;

      if (input.tenantId) {
        const tenantRef = pgRef.collection('tenants').doc(input.tenantId);
        const tenantSnapshot = await transaction.get(tenantRef);
        const tenantData = tenantSnapshot.data();
        if (!tenantSnapshot.exists || !tenantData) {
          throw new FunctionError(
            'not-found',
            ERROR_CODES.TENANT_NOT_FOUND,
            'This tenant no longer exists.',
          );
        }
        tenantName = typeof tenantData.fullName === 'string' ? tenantData.fullName : null;
        const assignment =
          typeof tenantData.currentAssignment === 'object' && tenantData.currentAssignment !== null
            ? (tenantData.currentAssignment as Record<string, unknown>)
            : null;
        if (assignment) {
          floorId = typeof assignment.floorId === 'string' ? assignment.floorId : floorId;
          floorNumber =
            typeof assignment.floorNumber === 'number' ? assignment.floorNumber : floorNumber;
          roomId = typeof assignment.roomId === 'string' ? assignment.roomId : roomId;
          roomNumber =
            typeof assignment.roomNumber === 'string' ? assignment.roomNumber : roomNumber;
        }
      }

      const now = FieldValue.serverTimestamp();
      transaction.create(pgRef.collection('complaints').doc(complaintId), {
        id: complaintId,
        pgId: input.pgId,
        tenantId: input.tenantId,
        tenantName,
        floorId,
        floorNumber,
        roomId,
        roomNumber,
        category: input.category,
        title: input.title,
        description: input.description,
        priority: input.priority,
        status: 'open',
        photoPaths: [],
        resolutionNote: null,
        resolvedAt: null,
        resolvedBy: null,
        createdBy: actor.uid,
        createdAt: now,
        updatedAt: now,
      });

      transaction.update(pgRef, {
        'counts.openComplaints': FieldValue.increment(1),
        updatedAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'complaint.create',
          targetType: 'complaint',
          targetId: complaintId,
          pgId: input.pgId,
          summary: `Logged complaint ${input.title}.`,
          metadata: {},
        }),
      );

      transaction.create(idempotencyRef, {
        uid: actor.uid,
        operation: 'createComplaint',
        clientKey: input.idempotencyKey,
        status: 'completed',
        resultRef: complaintId,
        resultSummary: { complaintId },
        createdAt: now,
        expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
      });
    });

    return await readComplaint(input.pgId, replayComplaintId ?? complaintId);
  },
);

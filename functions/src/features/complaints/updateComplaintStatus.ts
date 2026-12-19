import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateComplaintStatusCallableSchema } from '../../../../shared/schemas/complaints';
import type { ComplaintDetails } from '../../../../shared/types/complaints';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readComplaint } from './helpers';

function isOpenStatus(status: string): boolean {
  return status === 'open' || status === 'in_progress';
}

export const updateComplaintStatus = defineCallable<unknown, ComplaintDetails>(
  'updateComplaintStatus',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updateComplaintStatusCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const complaintRef = pgRef.collection('complaints').doc(input.complaintId);

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const snapshot = await transaction.get(complaintRef);
      const data = snapshot.data();
      if (!snapshot.exists || !data) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.REQUEST_FAILED,
          'This complaint no longer exists.',
        );
      }
      const oldStatus = typeof data.status === 'string' ? data.status : 'open';
      const wasOpen = isOpenStatus(oldStatus);
      const isOpen = isOpenStatus(input.status);
      const now = FieldValue.serverTimestamp();
      const update: Record<string, unknown> = {
        status: input.status,
        resolutionNote: input.resolutionNote,
        updatedAt: now,
      };
      if (input.status === 'resolved' || input.status === 'closed') {
        update.resolvedAt = now;
        update.resolvedBy = actor.uid;
      } else {
        update.resolvedAt = null;
        update.resolvedBy = null;
      }
      transaction.update(complaintRef, update);
      if (wasOpen !== isOpen) {
        transaction.update(pgRef, {
          'counts.openComplaints': FieldValue.increment(isOpen ? 1 : -1),
          updatedAt: now,
        });
      }
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'complaint.status',
          targetType: 'complaint',
          targetId: input.complaintId,
          pgId: input.pgId,
          summary: `Updated complaint status to ${input.status}.`,
          metadata: {},
        }),
      );
    });

    return await readComplaint(input.pgId, input.complaintId);
  },
);

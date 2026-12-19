import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateNoticeCallableSchema } from '../../../../shared/schemas/notices';
import type { NoticeDetails } from '../../../../shared/types/notices';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readNotice } from './helpers';

export const updateNotice = defineCallable<unknown, NoticeDetails>(
  'updateNotice',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updateNoticeCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const noticeRef = pgRef.collection('notices').doc(input.noticeId);

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const snapshot = await transaction.get(noticeRef);
      const data = snapshot.data();
      if (!snapshot.exists || !data) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.REQUEST_FAILED,
          'This notice no longer exists.',
        );
      }
      const now = FieldValue.serverTimestamp();
      const update: Record<string, unknown> = {
        title: input.title,
        body: input.body,
        pinned: input.pinned,
        status: input.status,
        updatedAt: now,
      };
      if (input.status === 'published' && data.publishedAt == null) {
        update.publishedAt = now;
      }
      transaction.update(noticeRef, update);
      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'notice.update',
          targetType: 'notice',
          targetId: input.noticeId,
          pgId: input.pgId,
          summary: `Updated notice ${input.title}.`,
          metadata: {},
        }),
      );
    });

    return await readNotice(input.pgId, input.noticeId);
  },
);

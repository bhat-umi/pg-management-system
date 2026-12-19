import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { createNoticeCallableSchema } from '../../../../shared/schemas/notices';
import type { NoticeDetails } from '../../../../shared/types/notices';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readNotice } from './helpers';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const createNotice = defineCallable<unknown, NoticeDetails>(
  'createNotice',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(createNoticeCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const noticeId = pgRef.collection('notices').doc().id;
    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_createNotice_${input.idempotencyKey}`);

    let replayNoticeId: string | null = null;

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const idempotencySnapshot = await transaction.get(idempotencyRef);
      if (idempotencySnapshot.exists) {
        const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
        if (previous?.status === 'completed' && typeof previous.resultRef === 'string') {
          replayNoticeId = previous.resultRef;
          return;
        }
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'This request was already used. Try again with a new request.',
        );
      }

      const now = FieldValue.serverTimestamp();
      transaction.create(pgRef.collection('notices').doc(noticeId), {
        id: noticeId,
        pgId: input.pgId,
        title: input.title,
        body: input.body,
        status: 'published',
        pinned: input.pinned,
        publishedAt: now,
        expiresAt: null,
        createdBy: actor.uid,
        createdAt: now,
        updatedAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'notice.create',
          targetType: 'notice',
          targetId: noticeId,
          pgId: input.pgId,
          summary: `Published notice ${input.title}.`,
          metadata: {},
        }),
      );

      transaction.create(idempotencyRef, {
        uid: actor.uid,
        operation: 'createNotice',
        clientKey: input.idempotencyKey,
        status: 'completed',
        resultRef: noticeId,
        resultSummary: { noticeId },
        createdAt: now,
        expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
      });
    });

    return await readNotice(input.pgId, replayNoticeId ?? noticeId);
  },
);

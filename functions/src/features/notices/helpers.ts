import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { NoticeDetails } from '../../../../shared/types/notices';

import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { toIsoString } from '../pg/helpers';

export function noticeFromData(noticeId: string, raw: Record<string, unknown>): NoticeDetails {
  return {
    id: noticeId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    body: typeof raw.body === 'string' ? raw.body : '',
    status: raw.status as NoticeDetails['status'],
    pinned: raw.pinned === true,
    publishedAt: toIsoString(raw.publishedAt),
    expiresAt: toIsoString(raw.expiresAt),
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export async function readNotice(pgId: string, noticeId: string): Promise<NoticeDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('notices').doc(noticeId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.REQUEST_FAILED,
      'This notice no longer exists.',
    );
  }
  return noticeFromData(noticeId, data);
}

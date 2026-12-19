import { ERROR_CODES } from '@shared/constants/errors';
import type { NoticeDetails } from '@shared/types/notices';

import { AppError } from '@/lib/errors/app-error';
import { getDemoDb, newDemoId, updateDemoDb } from '@/lib/demo/store';
import type { DemoDb, DemoNotice } from '@/lib/demo/types';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  CreateNoticeCommand,
  NoticeRepository,
  UpdateNoticeCommand,
} from './noticeRepository.interface';

function toNotice(item: DemoNotice): NoticeDetails {
  return {
    id: item.id,
    pgId: item.pgId,
    title: item.title,
    body: item.body,
    status: item.status,
    pinned: item.pinned,
    publishedAt: item.publishedAt,
    expiresAt: item.expiresAt,
    createdBy: item.createdBy,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export const demoNoticeRepository: NoticeRepository = {
  async listNotices(pgId) {
    return clone(
      getDemoDb()
        .notices.filter((item) => item.pgId === pgId)
        .map(toNotice)
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return String(b.publishedAt ?? b.createdAt).localeCompare(
            String(a.publishedAt ?? a.createdAt),
          );
        }),
    );
  },

  async createNotice(input: CreateNoticeCommand) {
    return updateDemoDb((db: DemoDb) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const now = nowIso();
      const item: DemoNotice = {
        id: newDemoId('notice'),
        pgId: input.pgId,
        title: input.title,
        body: input.body,
        status: 'published',
        pinned: input.pinned,
        publishedAt: now,
        expiresAt: null,
        createdBy: 'demo-owner',
        createdAt: now,
        updatedAt: now,
      };
      db.notices.push(item);
      pg.updatedAt = now;
      return clone(toNotice(item));
    });
  },

  async updateNotice(input: UpdateNoticeCommand) {
    return updateDemoDb((db: DemoDb) => {
      const item = db.notices.find(
        (entry) => entry.pgId === input.pgId && entry.id === input.noticeId,
      );
      if (!item) {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This notice no longer exists.');
      }
      const pg = db.pgs.find((entry) => entry.id === input.pgId);
      const now = nowIso();
      item.title = input.title;
      item.body = input.body;
      item.pinned = input.pinned;
      item.status = input.status;
      if (input.status === 'published' && !item.publishedAt) {
        item.publishedAt = now;
      }
      item.updatedAt = now;
      if (pg) pg.updatedAt = now;
      return clone(toNotice(item));
    });
  },
};

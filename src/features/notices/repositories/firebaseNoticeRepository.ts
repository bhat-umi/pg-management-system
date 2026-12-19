import { collection, getDocs, Timestamp, type DocumentData } from 'firebase/firestore';

import type { NoticeDetails } from '@shared/types/notices';

import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type {
  CreateNoticeCommand,
  NoticeRepository,
  UpdateNoticeCommand,
} from './noticeRepository.interface';

function toPlain<T>(value: unknown): T {
  if (value instanceof Timestamp) return value.toDate().toISOString() as T;
  if (Array.isArray(value)) return value.map((item) => toPlain<unknown>(item)) as T;
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = toPlain<unknown>(entry);
    }
    return result as T;
  }
  return value as T;
}

function mapDocument<T>(id: string, data: DocumentData): T {
  return { ...toPlain<T>(data), id };
}

export const firebaseNoticeRepository: NoticeRepository = {
  async listNotices(pgId) {
    try {
      const snapshot = await getDocs(collection(getFirebaseDb(), 'pgs', pgId, 'notices'));
      const items = snapshot.docs.map((doc) => mapDocument<NoticeDetails>(doc.id, doc.data()));
      return items.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return String(b.publishedAt ?? b.createdAt).localeCompare(
          String(a.publishedAt ?? a.createdAt),
        );
      });
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createNotice(input: CreateNoticeCommand) {
    try {
      return await callFunction<CreateNoticeCommand, NoticeDetails>('createNotice', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updateNotice(input: UpdateNoticeCommand) {
    try {
      return await callFunction<UpdateNoticeCommand, NoticeDetails>('updateNotice', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

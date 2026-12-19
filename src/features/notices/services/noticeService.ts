import { ERROR_CODES } from '@shared/constants/errors';
import {
  createNoticeCallableSchema,
  noticeFormSchema,
  updateNoticeCallableSchema,
  type NoticeFormInput,
} from '@shared/schemas/notices';
import type { NoticeDetails } from '@shared/types/notices';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type { NoticeRepository } from '../repositories/noticeRepository.interface';

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export class NoticeService {
  constructor(
    private readonly repository: NoticeRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listNotices(pgId: string): Promise<NoticeDetails[]> {
    try {
      const items = await this.repository.listNotices(pgId);
      return [...items].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return String(b.publishedAt ?? b.createdAt).localeCompare(
          String(a.publishedAt ?? a.createdAt),
        );
      });
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async createNotice(pgId: string, input: NoticeFormInput): Promise<NoticeDetails> {
    const form = noticeFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const parsed = createNoticeCallableSchema.safeParse({
      pgId,
      title: form.data.title,
      body: form.data.body,
      pinned: form.data.pinned,
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.createNotice(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updateNotice(
    pgId: string,
    noticeId: string,
    input: NoticeFormInput,
  ): Promise<NoticeDetails> {
    const form = noticeFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const parsed = updateNoticeCallableSchema.safeParse({
      pgId,
      noticeId,
      title: form.data.title,
      body: form.data.body,
      pinned: form.data.pinned,
      status: form.data.status,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.updateNotice(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

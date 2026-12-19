import { z } from 'zod';

import { NOTICE_STATUSES } from '../types/notices';

const idSchema = z
  .string()
  .trim()
  .min(1, 'The selected record is invalid.')
  .max(128)
  .regex(/^\S+$/);

export const noticeStatusSchema = z.enum(NOTICE_STATUSES);

export const noticeFormSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(120),
  body: z
    .string()
    .trim()
    .min(2, 'Body must be at least 2 characters.')
    .max(2000, 'Body must be 2000 characters or fewer.'),
  pinned: z.boolean().default(false),
  status: noticeStatusSchema.default('published'),
});

export type NoticeFormInput = z.infer<typeof noticeFormSchema>;

export const createNoticeCallableSchema = z.object({
  pgId: idSchema,
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(2000),
  pinned: z.boolean(),
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updateNoticeCallableSchema = z.object({
  pgId: idSchema,
  noticeId: idSchema,
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(2000),
  pinned: z.boolean(),
  status: noticeStatusSchema,
});

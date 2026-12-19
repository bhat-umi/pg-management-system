export const NOTICE_STATUSES = ['draft', 'published', 'archived'] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

export interface NoticeDetails {
  id: string;
  pgId: string;
  title: string;
  body: string;
  status: NoticeStatus;
  pinned: boolean;
  publishedAt: string | null;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateNoticeCommand {
  pgId: string;
  title: string;
  body: string;
  pinned: boolean;
  idempotencyKey: string;
}

export interface UpdateNoticeCommand {
  pgId: string;
  noticeId: string;
  title: string;
  body: string;
  pinned: boolean;
  status: NoticeStatus;
}

import type { NoticeDetails } from '@shared/types/notices';
import type { CreateNoticeCommand, UpdateNoticeCommand } from '@shared/types/notices';

export type { CreateNoticeCommand, UpdateNoticeCommand };

export interface NoticeRepository {
  listNotices(pgId: string): Promise<NoticeDetails[]>;
  createNotice(input: CreateNoticeCommand): Promise<NoticeDetails>;
  updateNotice(input: UpdateNoticeCommand): Promise<NoticeDetails>;
}

import { isDemoMode } from '@/lib/demo/mode';

import { demoNoticeRepository } from '../repositories/demoNoticeRepository';
import { firebaseNoticeRepository } from '../repositories/firebaseNoticeRepository';
import { NoticeService } from './noticeService';

export const noticeService = new NoticeService(
  isDemoMode() ? demoNoticeRepository : firebaseNoticeRepository,
);

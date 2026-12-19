import { isDemoMode } from '@/lib/demo/mode';

import { demoAdminRepository } from '../repositories/demoAdminRepository';
import { firebaseAdminRepository } from '../repositories/firebaseAdminRepository';
import { AdminService } from './adminService';

export const adminService = new AdminService(
  isDemoMode() ? demoAdminRepository : firebaseAdminRepository,
);

import { isDemoMode } from '@/lib/demo/mode';

import { demoTenantRepository } from '../repositories/demoTenantRepository';
import { firebaseTenantRepository } from '../repositories/firebaseTenantRepository';
import { TenantService } from './tenantService';

export const tenantService = new TenantService(
  isDemoMode() ? demoTenantRepository : firebaseTenantRepository,
);

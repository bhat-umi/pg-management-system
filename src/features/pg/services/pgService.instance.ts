import { isDemoMode } from '@/lib/demo/mode';

import { demoPgRepository } from '../repositories/demoPgRepository';
import { firebasePgRepository } from '../repositories/firebasePgRepository';
import { PgService } from './pgService';

export const pgService = new PgService(isDemoMode() ? demoPgRepository : firebasePgRepository);

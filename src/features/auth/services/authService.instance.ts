import { isDemoMode } from '@/lib/demo/mode';

import { demoAuthRepository } from '../repositories/demoAuthRepository';
import { firebaseAuthRepository } from '../repositories/firebaseAuthRepository';
import { AuthService } from './authService';

export const authService = new AuthService(
  isDemoMode() ? demoAuthRepository : firebaseAuthRepository,
);

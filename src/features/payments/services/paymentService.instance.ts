import { isDemoMode } from '@/lib/demo/mode';

import { demoPaymentRepository } from '../repositories/demoPaymentRepository';
import { firebasePaymentRepository } from '../repositories/firebasePaymentRepository';
import { PaymentService } from './paymentService';

export const paymentService = new PaymentService(
  isDemoMode() ? demoPaymentRepository : firebasePaymentRepository,
);

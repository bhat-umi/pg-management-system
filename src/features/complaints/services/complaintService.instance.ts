import { isDemoMode } from '@/lib/demo/mode';

import { demoComplaintRepository } from '../repositories/demoComplaintRepository';
import { firebaseComplaintRepository } from '../repositories/firebaseComplaintRepository';
import { ComplaintService } from './complaintService';

export const complaintService = new ComplaintService(
  isDemoMode() ? demoComplaintRepository : firebaseComplaintRepository,
);

import type { ComplaintDetails } from '@shared/types/complaints';
import type {
  CreateComplaintCommand,
  UpdateComplaintStatusCommand,
} from '@shared/types/complaints';

export type { CreateComplaintCommand, UpdateComplaintStatusCommand };

export interface ComplaintRepository {
  listComplaints(pgId: string, status?: string): Promise<ComplaintDetails[]>;
  listComplaintsForTenant(pgId: string, tenantId: string): Promise<ComplaintDetails[]>;
  createComplaint(input: CreateComplaintCommand): Promise<ComplaintDetails>;
  updateComplaintStatus(input: UpdateComplaintStatusCommand): Promise<ComplaintDetails>;
}

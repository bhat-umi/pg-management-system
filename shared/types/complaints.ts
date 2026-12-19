export const COMPLAINT_CATEGORIES = [
  'plumbing',
  'electrical',
  'wifi',
  'housekeeping',
  'furniture',
  'other',
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_PRIORITIES = ['low', 'medium', 'high'] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export const COMPLAINT_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export interface ComplaintDetails {
  id: string;
  pgId: string;
  tenantId: string | null;
  tenantName: string | null;
  floorId: string | null;
  floorNumber: number | null;
  roomId: string | null;
  roomNumber: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  photoPaths: string[];
  resolutionNote: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateComplaintCommand {
  pgId: string;
  tenantId: string | null;
  floorId: string | null;
  roomId: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  idempotencyKey: string;
}

export interface UpdateComplaintStatusCommand {
  pgId: string;
  complaintId: string;
  status: ComplaintStatus;
  resolutionNote: string | null;
}

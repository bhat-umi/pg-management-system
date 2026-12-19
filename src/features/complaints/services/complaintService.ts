import { ERROR_CODES } from '@shared/constants/errors';
import {
  complaintFormSchema,
  complaintStatusSchema,
  createComplaintCallableSchema,
  updateComplaintStatusCallableSchema,
  type ComplaintFormInput,
} from '@shared/schemas/complaints';
import type { ComplaintDetails } from '@shared/types/complaints';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type { ComplaintRepository } from '../repositories/complaintRepository.interface';

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export class ComplaintService {
  constructor(
    private readonly repository: ComplaintRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listComplaints(pgId: string, status = 'all'): Promise<ComplaintDetails[]> {
    try {
      const items = await this.repository.listComplaints(pgId, status);
      return [...items].sort((left, right) =>
        String(right.createdAt).localeCompare(String(left.createdAt)),
      );
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async listComplaintsForTenant(pgId: string, tenantId: string): Promise<ComplaintDetails[]> {
    try {
      const items = await this.repository.listComplaintsForTenant(pgId, tenantId);
      return [...items].sort((left, right) =>
        String(right.createdAt).localeCompare(String(left.createdAt)),
      );
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async createComplaint(pgId: string, input: ComplaintFormInput): Promise<ComplaintDetails> {
    const form = complaintFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const tenantId = form.data.tenantId.trim() === '' ? null : form.data.tenantId.trim();
    const parsed = createComplaintCallableSchema.safeParse({
      pgId,
      tenantId,
      floorId: null,
      roomId: null,
      category: form.data.category,
      title: form.data.title,
      description: form.data.description,
      priority: form.data.priority,
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.createComplaint(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updateStatus(
    pgId: string,
    complaintId: string,
    status: string,
    resolutionNote: string,
  ): Promise<ComplaintDetails> {
    const parsedStatus = complaintStatusSchema.safeParse(status);
    if (!parsedStatus.success) {
      throw validationError({ status: 'Choose a valid status.' });
    }
    const note = resolutionNote.trim();
    const parsed = updateComplaintStatusCallableSchema.safeParse({
      pgId,
      complaintId,
      status: parsedStatus.data,
      resolutionNote: note === '' ? null : note,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    try {
      return await this.repository.updateComplaintStatus(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

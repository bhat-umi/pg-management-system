import { z } from 'zod';

import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
} from '../types/complaints';

const idSchema = z
  .string()
  .trim()
  .min(1, 'The selected record is invalid.')
  .max(128)
  .regex(/^\S+$/);

export const complaintCategorySchema = z.enum(COMPLAINT_CATEGORIES);
export const complaintPrioritySchema = z.enum(COMPLAINT_PRIORITIES);
export const complaintStatusSchema = z.enum(COMPLAINT_STATUSES);

export const complaintFormSchema = z.object({
  tenantId: z.string().trim().max(128).default(''),
  category: complaintCategorySchema,
  title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(120),
  description: z
    .string()
    .trim()
    .min(2, 'Description must be at least 2 characters.')
    .max(1000, 'Description must be 1000 characters or fewer.'),
  priority: complaintPrioritySchema,
});

export type ComplaintFormInput = z.infer<typeof complaintFormSchema>;

export const createComplaintCallableSchema = z.object({
  pgId: idSchema,
  tenantId: idSchema.nullable(),
  floorId: idSchema.nullable(),
  roomId: idSchema.nullable(),
  category: complaintCategorySchema,
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(1000),
  priority: complaintPrioritySchema,
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updateComplaintStatusCallableSchema = z.object({
  pgId: idSchema,
  complaintId: idSchema,
  status: complaintStatusSchema,
  resolutionNote: z.string().trim().max(500).nullable(),
});

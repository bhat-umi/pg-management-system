import { z } from 'zod';

import { EXPENSE_CATEGORIES, EXPENSE_PAYMENT_METHODS } from '../types/expenses';
import { isValidDateOnly } from '../utils/date';
import { positiveRupeesSchema } from './money';

const idSchema = z
  .string()
  .trim()
  .min(1, 'The selected record is invalid.')
  .max(128)
  .regex(/^\S+$/);

export const expenseCategorySchema = z.enum(EXPENSE_CATEGORIES);
export const expensePaymentMethodSchema = z.enum(EXPENSE_PAYMENT_METHODS);

export const expenseFormSchema = z.object({
  category: expenseCategorySchema,
  amountRupees: positiveRupeesSchema('Amount'),
  expenseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date in YYYY-MM-DD form.')
    .refine(isValidDateOnly, 'Enter a valid calendar date.'),
  vendor: z.string().trim().max(80, 'Vendor must be 80 characters or fewer.').default(''),
  description: z
    .string()
    .trim()
    .min(2, 'Description must be at least 2 characters.')
    .max(240, 'Description must be 240 characters or fewer.'),
  paymentMethod: expensePaymentMethodSchema,
  referenceNo: z.string().trim().max(80, 'Reference must be 80 characters or fewer.').default(''),
});

export type ExpenseFormInput = z.infer<typeof expenseFormSchema>;

export const createExpenseCallableSchema = z.object({
  pgId: idSchema,
  category: expenseCategorySchema,
  amountPaise: z.number().int().positive().max(100_000_000),
  expenseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDateOnly),
  vendor: z.string().trim().max(80).nullable(),
  description: z.string().trim().min(2).max(240),
  paymentMethod: expensePaymentMethodSchema,
  referenceNo: z.string().trim().max(80).nullable(),
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updateExpenseCallableSchema = z.object({
  pgId: idSchema,
  expenseId: idSchema,
  category: expenseCategorySchema,
  amountPaise: z.number().int().positive().max(100_000_000),
  expenseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDateOnly),
  vendor: z.string().trim().max(80).nullable(),
  description: z.string().trim().min(2).max(240),
  paymentMethod: expensePaymentMethodSchema,
  referenceNo: z.string().trim().max(80).nullable(),
});

export const voidExpenseCallableSchema = z.object({
  pgId: idSchema,
  expenseId: idSchema,
  reason: z.string().trim().min(2).max(200),
});

export const expenseMonthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const expenseReceiptPathSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^pgs\/[^/]+\/expenses\/[^/]+\/[^/]+$/);

export const expenseReceiptFileNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^/\\]+$/);

export const finalizeExpenseReceiptCallableSchema = z.object({
  pgId: idSchema,
  expenseId: idSchema,
  storagePath: expenseReceiptPathSchema,
  fileName: expenseReceiptFileNameSchema,
  contentType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  sizeBytes: z.number().int().positive(),
});

export const getExpenseReceiptUrlCallableSchema = z.object({
  pgId: idSchema,
  expenseId: idSchema,
});

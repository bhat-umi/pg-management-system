import { z } from 'zod';

import { MANUAL_PAYMENT_METHODS } from '../constants/billing';
import { positiveRupeesSchema, paiseAmountSchema } from './money';

const idSchema = z
  .string()
  .trim()
  .min(1, 'The selected record is invalid.')
  .max(128)
  .regex(/^\S+$/);

export const recordPaymentFormSchema = z.object({
  amountRupees: positiveRupeesSchema('Amount'),
  method: z.enum(MANUAL_PAYMENT_METHODS, { message: 'Choose a payment method.' }),
  referenceNo: z.string().trim().max(80, 'Reference must be 80 characters or fewer.').default(''),
  notes: z.string().trim().max(200, 'Notes must be 200 characters or fewer.').default(''),
});

export type RecordPaymentFormInput = z.infer<typeof recordPaymentFormSchema>;

export const recordPaymentCallableSchema = z.object({
  pgId: idSchema,
  billId: idSchema,
  amountPaise: paiseAmountSchema.refine((value) => value > 0, 'Payment must be greater than zero.'),
  method: z.enum(MANUAL_PAYMENT_METHODS),
  referenceNo: z.string().trim().max(80).nullable(),
  notes: z.string().trim().max(200).nullable(),
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

import { z } from 'zod';

import { BILLING_LIMITS, REFUND_METHODS } from '../constants/billing';
import type { EmergencyContact } from '../types/billing';
import { isValidBillingMonth, isValidDateOnly } from '../utils/date';
import { nonNegativeRupeesSchema, paiseAmountSchema, positiveRupeesSchema } from './money';

const PHONE_REGEX = /^\+[1-9]\d{7,14}$/;
const PHONE_MESSAGE = 'Enter a phone number with country code, for example +919876543210.';
const idSchema = z
  .string()
  .trim()
  .min(1, 'The selected record is invalid.')
  .max(128)
  .regex(/^\S+$/);

export const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date in YYYY-MM-DD form.')
  .refine(isValidDateOnly, 'Enter a valid calendar date.');

export const billingMonthSchema = z
  .string()
  .trim()
  .refine(isValidBillingMonth, 'Choose a valid billing month.');

const emailInputSchema = z
  .union([z.literal(''), z.string().trim().email('Enter a valid email address.')])
  .default('');

const emergencyNameSchema = z
  .string()
  .trim()
  .max(80, 'Contact name must be 80 characters or fewer.')
  .default('');
const emergencyPhoneSchema = z
  .string()
  .trim()
  .refine((value) => value === '' || PHONE_REGEX.test(value), PHONE_MESSAGE)
  .default('');
const emergencyRelationSchema = z
  .string()
  .trim()
  .max(40, 'Relation must be 40 characters or fewer.')
  .default('');

const tenantProfileFields = {
  fullName: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name must be 80 characters or fewer.'),
  phone: z.string().trim().regex(PHONE_REGEX, PHONE_MESSAGE),
  email: emailInputSchema,
  emergencyContactName: emergencyNameSchema,
  emergencyContactPhone: emergencyPhoneSchema,
  emergencyContactRelation: emergencyRelationSchema,
  depositRupees: nonNegativeRupeesSchema('Deposit').default('0'),
};

interface EmergencyFormValues {
  emergencyContactName: string;
  emergencyContactPhone: string;
}

function refineEmergencyContact(values: EmergencyFormValues, context: z.RefinementCtx) {
  const hasName = values.emergencyContactName.trim() !== '';
  const hasPhone = values.emergencyContactPhone.trim() !== '';
  if (hasName && !hasPhone) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['emergencyContactPhone'],
      message: 'Enter the emergency contact phone number.',
    });
  }
  if (hasPhone && !hasName) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['emergencyContactName'],
      message: 'Enter the emergency contact name.',
    });
  }
}

export function emergencyContactFromForm(values: EmergencyFormValues): EmergencyContact | null {
  const name = values.emergencyContactName.trim();
  const phone = values.emergencyContactPhone.trim();
  if (name === '' || phone === '') {
    return null;
  }
  return { name, phone, relation: null };
}

export const createTenantFormSchema = z
  .object({
    ...tenantProfileFields,
    bedId: z.string().trim().min(1, 'Choose a vacant bed.'),
    joiningDate: dateOnlySchema,
  })
  .superRefine(refineEmergencyContact);

export type CreateTenantFormInput = z.infer<typeof createTenantFormSchema>;

export const updateTenantFormSchema = z
  .object(tenantProfileFields)
  .superRefine(refineEmergencyContact);

export type UpdateTenantFormInput = z.infer<typeof updateTenantFormSchema>;

const emergencyContactCallableSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    phone: z.string().trim().regex(PHONE_REGEX, PHONE_MESSAGE),
    relation: z.string().trim().max(40).nullable(),
  })
  .nullable();

export const createTenantCallableSchema = z.object({
  pgId: idSchema,
  bedId: idSchema,
  fullName: tenantProfileFields.fullName,
  phone: tenantProfileFields.phone,
  email: z.string().trim().email().nullable(),
  emergencyContact: emergencyContactCallableSchema,
  joiningDate: dateOnlySchema,
  depositReceivedPaise: paiseAmountSchema,
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updateTenantCallableSchema = z.object({
  pgId: idSchema,
  tenantId: idSchema,
  fullName: tenantProfileFields.fullName,
  phone: tenantProfileFields.phone,
  email: z.string().trim().email().nullable(),
  emergencyContact: emergencyContactCallableSchema,
  depositReceivedPaise: paiseAmountSchema,
});

const refundMethodSchema = z.enum(REFUND_METHODS);

export const checkoutTenantFormSchema = z.object({
  checkoutDate: dateOnlySchema,
  rentPaidFromDepositRupees: nonNegativeRupeesSchema('Deposit used for rent'),
  deductionRupees: nonNegativeRupeesSchema('Deductions'),
  deductionNote: z.string().trim().max(200, 'Note must be 200 characters or fewer.').default(''),
  refundMethod: refundMethodSchema,
  refundReference: z
    .string()
    .trim()
    .max(80, 'Reference must be 80 characters or fewer.')
    .default(''),
});

export type CheckoutTenantFormInput = z.infer<typeof checkoutTenantFormSchema>;

export const checkoutTenantCallableSchema = z.object({
  pgId: idSchema,
  tenantId: idSchema,
  checkoutDate: dateOnlySchema,
  rentPaidFromDepositPaise: paiseAmountSchema,
  deductions: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        amountPaise: paiseAmountSchema,
        note: z.string().trim().max(200).nullable(),
      }),
    )
    .max(BILLING_LIMITS.maxDeductions),
  refundMethod: refundMethodSchema.nullable(),
  refundReference: z.string().trim().max(80).nullable(),
});

export const adjustRentBillFormSchema = z.object({
  mode: z.enum(['discount', 'extra']),
  label: z
    .string()
    .trim()
    .min(2, 'Label must be at least 2 characters.')
    .max(60, 'Label must be 60 characters or fewer.'),
  amountRupees: positiveRupeesSchema('Amount'),
  reason: z
    .string()
    .trim()
    .min(2, 'Reason must be at least 2 characters.')
    .max(200, 'Reason must be 200 characters or fewer.'),
});

export type AdjustRentBillFormInput = z.infer<typeof adjustRentBillFormSchema>;

export const adjustRentBillCallableSchema = z.object({
  pgId: idSchema,
  billId: idSchema,
  label: z.string().trim().min(2).max(60),
  amountPaise: z
    .number({ invalid_type_error: 'Enter a valid adjustment.' })
    .int('Adjustment must be whole paise.')
    .refine((value) => value !== 0, 'Adjustment cannot be zero.')
    .refine((value) => Math.abs(value) <= BILLING_LIMITS.maxMoneyPaise, 'Adjustment is too large.'),
  reason: z.string().trim().min(2).max(200),
});

export const ensureRentBillsCallableSchema = z.object({
  pgId: idSchema,
  billingMonth: billingMonthSchema,
});

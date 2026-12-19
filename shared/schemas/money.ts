import { z } from 'zod';

import { BILLING_LIMITS } from '../constants/billing';
import { parseRupeesToPaise } from '../utils/pg';

const RUPEE_INPUT_REGEX = /^\d{1,8}(?:\.\d{1,2})?$/;

function moneyRupeesSchema(label: string, allowZero: boolean) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .superRefine((value, context) => {
      if (!RUPEE_INPUT_REGEX.test(value)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Enter ${label.toLowerCase()} in rupees, for example 6500 or 6500.50.`,
        });
        return;
      }
      const paise = parseRupeesToPaise(value);
      if (paise === null) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Enter ${label.toLowerCase()} in rupees.`,
        });
        return;
      }
      if (!allowZero && paise <= 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be greater than zero.`,
        });
      }
      if (paise > BILLING_LIMITS.maxMoneyPaise) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} is too large.`,
        });
      }
    });
}

export function positiveRupeesSchema(label: string) {
  return moneyRupeesSchema(label, false);
}

export function nonNegativeRupeesSchema(label: string) {
  return moneyRupeesSchema(label, true);
}

export const paiseAmountSchema = z
  .number({ invalid_type_error: 'Enter a valid amount.' })
  .int('Amount must be a whole number of paise.')
  .min(0, 'Amount cannot be negative.')
  .max(BILLING_LIMITS.maxMoneyPaise, 'Amount is too large.');

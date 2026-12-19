import { z } from 'zod';

import {
  NEW_PASSWORD_REGEX,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from '../constants/auth';

const EMAIL_MESSAGE = 'Enter a valid email address.';
const PHONE_REGEX = /^\+[1-9]\d{7,14}$/;
const PHONE_MESSAGE = 'Enter a phone number with country code, for example +919876543210.';

const emailSchema = z.string().min(1, 'Email is required.').max(254).email(EMAIL_MESSAGE);

const displayNameSchema = z
  .string()
  .min(2, 'Name must be at least 2 characters.')
  .max(80, 'Name must be 80 characters or fewer.')
  .refine((value) => value.trim().length >= 2, 'Name must be at least 2 characters.');

const optionalPhoneSchema = z
  .string()
  .refine((value) => value.trim() === '' || PHONE_REGEX.test(value.trim()), PHONE_MESSAGE)
  .default('');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.').max(PASSWORD_MAX_LENGTH),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, 'Password must be at least 10 characters.')
  .max(PASSWORD_MAX_LENGTH, 'Password must be 128 characters or fewer.')
  .regex(NEW_PASSWORD_REGEX, PASSWORD_POLICY_MESSAGE);

export const initialPasswordChangeInputSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(PASSWORD_MAX_LENGTH),
    newPassword: newPasswordSchema,
  })
  .superRefine((values, context) => {
    if (values.newPassword === values.currentPassword) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPassword'],
        message: 'Choose a new password that is different from the current password.',
      });
    }
  });

export type InitialPasswordChangeInput = z.infer<typeof initialPasswordChangeInputSchema>;

export const changeInitialPasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(PASSWORD_MAX_LENGTH),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .superRefine((values, context) => {
    if (values.newPassword !== values.confirmPassword) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'The passwords do not match.',
      });
    }

    if (values.newPassword === values.currentPassword) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPassword'],
        message: 'Choose a new password that is different from the current password.',
      });
    }
  });

export type ChangeInitialPasswordFormValues = z.infer<typeof changeInitialPasswordFormSchema>;

export const createOwnerSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  phone: optionalPhoneSchema,
});

export type CreateOwnerInput = z.infer<typeof createOwnerSchema>;

export const updateOwnerSchema = createOwnerSchema;

export type UpdateOwnerInput = z.infer<typeof updateOwnerSchema>;

export const createOwnerCallableSchema = createOwnerSchema.extend({
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updateOwnerCallableSchema = updateOwnerSchema.extend({
  uid: z.string().min(1, 'Owner ID is required.'),
});

export const ownerUidCallableSchema = z.object({
  uid: z.string().min(1, 'Owner ID is required.'),
});

import { z } from 'zod';

import {
  DEFAULT_COUNTRY,
  DEFAULT_RENT_DUE_DAY,
  DEFAULT_TIMEZONE,
  PG_LIMITS,
} from '../constants/pg';
import {
  formatPaiseInput,
  isValidTimezone,
  parseReminderDaysInput,
  parseRupeesToPaise,
} from '../utils/pg';

const PHONE_REGEX = /^\+[1-9]\d{7,14}$/;
const PHONE_MESSAGE = 'Enter a phone number with country code, for example +919876543210.';
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
const ID_MESSAGE = 'The selected record is invalid.';

const pgIdSchema = z
  .string()
  .trim()
  .min(1, ID_MESSAGE)
  .max(128, ID_MESSAGE)
  .regex(/^\S+$/, ID_MESSAGE);
const floorIdSchema = z.string().regex(/^f(?:[0-9]|[1-4][0-9])$/, 'Choose a valid floor.');
const roomIdSchema = z
  .string()
  .trim()
  .min(1, ID_MESSAGE)
  .max(128, ID_MESSAGE)
  .regex(/^\S+$/, ID_MESSAGE);

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(80, 'Name must be 80 characters or fewer.');
const contactNumberSchema = z.string().trim().regex(PHONE_REGEX, PHONE_MESSAGE);

const addressSchema = z.object({
  line1: z
    .string()
    .trim()
    .min(3, 'Address line 1 must be at least 3 characters.')
    .max(120, 'Address line 1 must be 120 characters or fewer.'),
  line2: z.string().trim().max(120, 'Address line 2 must be 120 characters or fewer.').default(''),
  city: z
    .string()
    .trim()
    .min(2, 'City must be at least 2 characters.')
    .max(60, 'City must be 60 characters or fewer.'),
  state: z
    .string()
    .trim()
    .min(2, 'State must be at least 2 characters.')
    .max(60, 'State must be 60 characters or fewer.'),
  pincode: z.string().trim().regex(PINCODE_REGEX, 'Enter a valid 6-digit PIN code.'),
  country: z
    .string()
    .trim()
    .min(2, 'Country must be at least 2 characters.')
    .max(60, 'Country must be 60 characters or fewer.')
    .default(DEFAULT_COUNTRY),
});

const floorCountSchema = z
  .number({ invalid_type_error: 'Choose the number of floors.' })
  .int('Floor count must be a whole number.')
  .min(PG_LIMITS.minFloors, 'Add at least one floor.')
  .max(PG_LIMITS.maxFloors, `A PG can have at most ${PG_LIMITS.maxFloors} floors.`);

export const createPgFormSchema = z.object({
  name: nameSchema,
  contactNumber: contactNumberSchema,
  address: addressSchema,
  floorCount: floorCountSchema,
});

export type CreatePgFormInput = z.infer<typeof createPgFormSchema>;

export const updatePgFormSchema = createPgFormSchema.omit({ floorCount: true });

export type UpdatePgFormInput = z.infer<typeof updatePgFormSchema>;

export const createPgCallableSchema = createPgFormSchema.extend({
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updatePgCallableSchema = updatePgFormSchema.extend({
  pgId: pgIdSchema,
});

export const updateFloorCountCallableSchema = z.object({
  pgId: pgIdSchema,
  floorCount: floorCountSchema,
});

const timezoneSchema = z
  .string()
  .trim()
  .min(1, 'Timezone is required.')
  .max(60, 'Timezone is too long.')
  .refine(isValidTimezone, 'Enter a valid timezone, for example Asia/Kolkata.');

export const pgSettingsCallableSchema = z.object({
  timezone: timezoneSchema,
  rentDueDay: z
    .number({ invalid_type_error: 'Choose a rent due day.' })
    .int('Rent due day must be a whole number.')
    .min(1, 'Rent due day must be between 1 and 28.')
    .max(28, 'Rent due day must be between 1 and 28.'),
  remindersEnabled: z.boolean(),
  reminderDaysBefore: z
    .array(
      z
        .number({ invalid_type_error: 'Reminder days must be numbers.' })
        .int('Reminder days must be whole numbers.')
        .min(0, 'Reminder days must be between 0 and 30.')
        .max(PG_LIMITS.maxReminderDaysBefore, 'Reminder days must be between 0 and 30.'),
    )
    .min(1, 'Add at least one reminder day.')
    .max(PG_LIMITS.maxReminderDays, `Use at most ${PG_LIMITS.maxReminderDays} reminder days.`)
    .refine(
      (days) => days.every((day, index) => index === 0 || day > (days[index - 1] ?? day)),
      'Reminder days must be unique and sorted.',
    ),
});

export type PgSettingsInput = z.infer<typeof pgSettingsCallableSchema>;

export const updatePgSettingsCallableSchema = z.object({
  pgId: pgIdSchema,
  settings: pgSettingsCallableSchema,
});

export const pgSettingsFormSchema = z.object({
  timezone: timezoneSchema,
  rentDueDay: z
    .number({ invalid_type_error: 'Choose a rent due day.' })
    .int('Rent due day must be a whole number.')
    .min(1, 'Rent due day must be between 1 and 28.')
    .max(28, 'Rent due day must be between 1 and 28.'),
  remindersEnabled: z.boolean(),
  reminderDaysBeforeInput: z
    .string()
    .trim()
    .max(80, 'Reminder days list is too long.')
    .refine(
      (value) => parseReminderDaysInput(value) !== null,
      `Use 1 to ${PG_LIMITS.maxReminderDays} numbers from 0 to ${PG_LIMITS.maxReminderDaysBefore}, separated by commas.`,
    ),
});

export type PgSettingsFormInput = z.infer<typeof pgSettingsFormSchema>;

export function parsePgSettingsForm(input: PgSettingsFormInput): PgSettingsInput | null {
  const days = parseReminderDaysInput(input.reminderDaysBeforeInput);
  if (!days) {
    return null;
  }

  return {
    timezone: input.timezone.trim(),
    rentDueDay: input.rentDueDay,
    remindersEnabled: input.remindersEnabled,
    reminderDaysBefore: days,
  };
}

export const DEFAULT_PG_SETTINGS_INPUT: PgSettingsInput = {
  timezone: DEFAULT_TIMEZONE,
  rentDueDay: DEFAULT_RENT_DUE_DAY,
  remindersEnabled: true,
  reminderDaysBefore: [...PG_LIMITS.reminderDaysBeforeDefault],
};

const roomNumberSchema = z
  .string()
  .trim()
  .min(1, 'Room number is required.')
  .max(
    PG_LIMITS.maxRoomNumberLength,
    `Room number must be ${PG_LIMITS.maxRoomNumberLength} characters or fewer.`,
  )
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/,
    'Use letters, numbers, spaces, dash, underscore, or dot.',
  );

const roomTypeSchema = z
  .number({ invalid_type_error: 'Choose the number of beds.' })
  .int('Room type must be a whole number.')
  .min(PG_LIMITS.minRoomType, 'Choose 1 to 4 beds.')
  .max(PG_LIMITS.maxRoomType, 'Choose 1 to 4 beds.');

const rentRupeesSchema = z
  .string()
  .trim()
  .min(1, 'Rent per bed is required.')
  .superRefine((value, context) => {
    const paise = parseRupeesToPaise(value);
    if (paise === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter rent in rupees, for example 6500 or 6500.50.',
      });
      return;
    }
    if (paise < PG_LIMITS.minRentPerBedPaise) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Rent must be greater than zero.' });
    }
    if (paise > PG_LIMITS.maxRentPerBedPaise) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Rent per bed must not be more than ₹${formatPaiseInput(PG_LIMITS.maxRentPerBedPaise)}.`,
      });
    }
  });

const rentPerBedPaiseSchema = z
  .number({ invalid_type_error: 'Rent per bed is required.' })
  .int('Rent per bed must be a whole number of paise.')
  .min(PG_LIMITS.minRentPerBedPaise, 'Rent must be greater than zero.')
  .max(PG_LIMITS.maxRentPerBedPaise, 'Rent per bed is too large.');

export const createRoomFormSchema = z.object({
  floorId: floorIdSchema,
  roomNumber: roomNumberSchema,
  roomType: roomTypeSchema,
  rentRupees: rentRupeesSchema,
});

export type CreateRoomFormInput = z.infer<typeof createRoomFormSchema>;

export const updateRoomFormSchema = createRoomFormSchema.omit({ floorId: true });

export type UpdateRoomFormInput = z.infer<typeof updateRoomFormSchema>;

export const createRoomCallableSchema = z.object({
  pgId: pgIdSchema,
  floorId: floorIdSchema,
  roomNumber: roomNumberSchema,
  roomType: roomTypeSchema,
  rentPerBedPaise: rentPerBedPaiseSchema,
  idempotencyKey: z.string().uuid('Idempotency key must be a UUID.'),
});

export const updateRoomCallableSchema = z.object({
  pgId: pgIdSchema,
  roomId: roomIdSchema,
  roomNumber: roomNumberSchema,
  roomType: roomTypeSchema,
  rentPerBedPaise: rentPerBedPaiseSchema,
});

export const deleteRoomCallableSchema = z.object({
  pgId: pgIdSchema,
  roomId: roomIdSchema,
});

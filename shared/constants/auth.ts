export const USER_ROLES = ['super_admin', 'pg_owner'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const SUPER_ADMIN_ROLE: UserRole = 'super_admin';
export const PG_OWNER_ROLE: UserRole = 'pg_owner';

export const ACCOUNT_STATUSES = ['active', 'disabled'] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_POLICY_MESSAGE =
  'Use 10 to 128 characters with at least one uppercase letter, one lowercase letter, and one number.';

export const NEW_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/;

export const FUNCTIONS_REGION = 'asia-south1';

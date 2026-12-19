import { ERROR_CODES, type FieldErrors } from '@shared/constants/errors';

import { AppError } from './app-error';

const SAFE_MESSAGES: Record<string, string> = {
  [ERROR_CODES.VALIDATION_ERROR]: 'Check the highlighted fields and try again.',
  [ERROR_CODES.UNAUTHENTICATED]: 'Sign in to continue.',
  [ERROR_CODES.FORBIDDEN]: 'You do not have permission to do this.',
  [ERROR_CODES.ACCOUNT_DISABLED]: 'This account is disabled. Contact the administrator.',
  [ERROR_CODES.PROFILE_NOT_FOUND]: 'Your account profile is missing. Contact the administrator.',
  [ERROR_CODES.INVALID_CREDENTIALS]: 'The email or password is incorrect.',
  [ERROR_CODES.INVALID_CURRENT_PASSWORD]: 'The current password is incorrect.',
  [ERROR_CODES.PASSWORD_CHANGE_NOT_REQUIRED]: 'You do not need to change your password.',
  [ERROR_CODES.PASSWORD_UNCHANGED]:
    'Choose a new password that is different from the current password.',
  [ERROR_CODES.OWNER_EMAIL_IN_USE]: 'An account already uses this email address.',
  [ERROR_CODES.OWNER_HAS_PGS]: 'Delete the owner’s PGs before deleting the owner.',
  [ERROR_CODES.OWNER_NOT_FOUND]: 'This owner account no longer exists.',
  [ERROR_CODES.OWNER_TARGET_INVALID]: 'This account cannot be managed as a PG Owner.',
  [ERROR_CODES.PG_NOT_FOUND]: 'This PG no longer exists.',
  [ERROR_CODES.PG_ARCHIVED]: 'This PG is archived and cannot be changed.',
  [ERROR_CODES.FLOOR_NOT_FOUND]: 'The selected floor no longer exists.',
  [ERROR_CODES.FLOOR_HAS_ROOMS]: 'Remove the rooms on this floor before reducing the floor count.',
  [ERROR_CODES.ROOM_NOT_FOUND]: 'This room no longer exists.',
  [ERROR_CODES.ROOM_NUMBER_IN_USE]: 'Another room already uses this number.',
  [ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS]: 'Move or check out the tenants on the occupied beds first.',
  [ERROR_CODES.TENANT_NOT_FOUND]: 'This tenant no longer exists.',
  [ERROR_CODES.TENANT_NOT_ACTIVE]: 'This tenant is already checked out.',
  [ERROR_CODES.BED_NOT_AVAILABLE]: 'This bed is no longer vacant. Choose another bed.',
  [ERROR_CODES.BILL_NOT_FOUND]: 'This bill no longer exists.',
  [ERROR_CODES.BILL_NOT_PAYABLE]: 'This bill has no balance to pay.',
  [ERROR_CODES.PAYMENT_EXCEEDS_BALANCE]: 'Payment cannot be more than the bill balance.',
  [ERROR_CODES.ADJUSTMENT_INVALID]: 'This adjustment is not valid for the bill.',
  [ERROR_CODES.CHECKOUT_INVALID]: 'Check the deposit amounts and try again.',
  [ERROR_CODES.RECEIPT_NOT_FOUND]: 'This receipt was not found.',
  [ERROR_CODES.CONFIGURATION_ERROR]:
    'Firebase is not configured. Add the VITE_FIREBASE values to .env.local and restart the app.',
  [ERROR_CODES.TOO_MANY_REQUESTS]: 'Too many attempts. Wait a moment and try again.',
  [ERROR_CODES.SERVICE_UNAVAILABLE]: 'The service is unavailable right now. Try again.',
  [ERROR_CODES.REQUEST_FAILED]: 'The request could not be completed.',
  [ERROR_CODES.INTERNAL_ERROR]: 'Something went wrong on the server. Try again.',
  [ERROR_CODES.NETWORK_ERROR]: 'Check your internet connection and try again.',
  [ERROR_CODES.UNKNOWN_ERROR]: 'Something went wrong. Try again.',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readFieldErrors(value: unknown): FieldErrors | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const result: FieldErrors = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') {
      result[key] = entry;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

function codeFromFirebase(rawCode: string): string {
  if (
    rawCode === 'auth/invalid-credential' ||
    rawCode === 'auth/invalid-email' ||
    rawCode === 'auth/user-not-found' ||
    rawCode === 'auth/wrong-password'
  ) {
    return ERROR_CODES.INVALID_CREDENTIALS;
  }

  if (rawCode === 'auth/user-disabled') {
    return ERROR_CODES.ACCOUNT_DISABLED;
  }

  if (rawCode === 'auth/too-many-requests' || rawCode === 'functions/resource-exhausted') {
    return ERROR_CODES.TOO_MANY_REQUESTS;
  }

  if (
    rawCode === 'auth/network-request-failed' ||
    rawCode === 'functions/unavailable' ||
    rawCode === 'unavailable'
  ) {
    return ERROR_CODES.NETWORK_ERROR;
  }

  if (rawCode === 'permission-denied' || rawCode === 'functions/permission-denied') {
    return ERROR_CODES.FORBIDDEN;
  }

  if (rawCode === 'unauthenticated' || rawCode === 'functions/unauthenticated') {
    return ERROR_CODES.UNAUTHENTICATED;
  }

  if (rawCode === 'functions/invalid-argument') {
    return ERROR_CODES.VALIDATION_ERROR;
  }

  if (rawCode === 'functions/internal') {
    return ERROR_CODES.INTERNAL_ERROR;
  }

  if (rawCode === 'functions/failed-precondition' || rawCode === 'functions/already-exists') {
    return ERROR_CODES.REQUEST_FAILED;
  }

  return ERROR_CODES.UNKNOWN_ERROR;
}

/**
 * Turns Firebase, callable, and unknown errors into one safe AppError.
 * Raw SDK messages are never shown to the user.
 */
export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (isRecord(error)) {
    const details = isRecord(error.details) ? error.details : undefined;
    const detailCode = typeof details?.code === 'string' ? details.code : undefined;

    if (detailCode) {
      return new AppError(detailCode, SAFE_MESSAGES[detailCode] ?? SAFE_MESSAGES.UNKNOWN_ERROR!, {
        fieldErrors: readFieldErrors(details?.fieldErrors),
        cause: error,
      });
    }

    if (typeof error.code === 'string') {
      const code = codeFromFirebase(error.code);
      return new AppError(code, SAFE_MESSAGES[code] ?? SAFE_MESSAGES.UNKNOWN_ERROR!, {
        cause: error,
      });
    }
  }

  return new AppError(ERROR_CODES.UNKNOWN_ERROR, SAFE_MESSAGES.UNKNOWN_ERROR!, { cause: error });
}

export function getErrorMessage(error: unknown): string {
  return normalizeError(error).message;
}

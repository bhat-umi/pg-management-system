import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';

import type { ErrorCode, FieldErrors } from '../../../shared/constants/errors';
import { ERROR_CODES } from '../../../shared/constants/errors';

export class FunctionError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors?: FieldErrors;
  readonly httpStatus: FunctionsErrorCode;

  constructor(
    httpStatus: FunctionsErrorCode,
    code: ErrorCode,
    message: string,
    fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = 'FunctionError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.httpStatus = httpStatus;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function toHttpsError(error: unknown, context?: string): HttpsError {
  if (error instanceof FunctionError) {
    return new HttpsError(error.httpStatus, error.message, {
      code: error.code,
      fieldErrors: error.fieldErrors,
    });
  }

  console.error(`Unhandled Cloud Function error${context ? ` in ${context}` : ''}`, error);
  return new HttpsError('internal', 'Something went wrong. Try again.', {
    code: ERROR_CODES.INTERNAL_ERROR,
  });
}

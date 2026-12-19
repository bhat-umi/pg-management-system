import type { FieldErrors } from '@shared/constants/errors';

export interface AppErrorOptions {
  fieldErrors?: FieldErrors;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: string;
  readonly fieldErrors?: FieldErrors;
  readonly cause?: unknown;

  constructor(code: string, message: string, options: AppErrorOptions = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.fieldErrors = options.fieldErrors;
    this.cause = options.cause;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

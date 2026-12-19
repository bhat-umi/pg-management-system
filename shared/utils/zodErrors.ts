import type { FieldErrors } from '../constants/errors';

interface ZodIssueLike {
  path: PropertyKey[];
  message: string;
}

interface ZodErrorLike {
  issues: ZodIssueLike[];
}

/**
 * Keep the first error for each field path. This shape is safe to send to the
 * client and maps directly to React Hook Form field errors.
 */
export function zodFieldErrors(error: ZodErrorLike): FieldErrors {
  const fieldErrors: FieldErrors = {};

  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.');
    if (key !== '' && fieldErrors[key] === undefined) {
      fieldErrors[key] = issue.message;
    }
  }

  return fieldErrors;
}

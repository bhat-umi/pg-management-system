import type { TypeOf, ZodTypeAny } from 'zod';

import { ERROR_CODES } from '../../../shared/constants/errors';
import { zodFieldErrors } from '../../../shared/utils/zodErrors';

import { FunctionError } from './errors';

export function parseInput<TSchema extends ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): TypeOf<TSchema> {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new FunctionError(
      'invalid-argument',
      ERROR_CODES.VALIDATION_ERROR,
      'Check the highlighted fields and try again.',
      zodFieldErrors(result.error),
    );
  }

  return result.data as TypeOf<TSchema>;
}

import { onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { FUNCTIONS_REGION } from '../../../shared/constants/auth';

import { toHttpsError } from './errors';

/**
 * One wrapper for every callable. It applies the region, converts our domain
 * errors to HttpsError, and hides unexpected errors behind a request-safe code.
 */
export function defineCallable<TInput, TResult>(
  name: string,
  handler: (request: CallableRequest<TInput>) => Promise<TResult>,
) {
  return onCall({ region: FUNCTIONS_REGION }, async (request: CallableRequest<unknown>) => {
    try {
      return await handler(request as CallableRequest<TInput>);
    } catch (error) {
      throw toHttpsError(error, name);
    }
  });
}

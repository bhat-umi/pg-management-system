import { httpsCallable } from 'firebase/functions';

import { normalizeError } from '@/lib/errors/normalizeError';

import { getFirebaseFunctions } from './functions';

/**
 * The only client entry point for callable functions. Errors are converted to
 * AppError before they reach services or UI code.
 */
export async function callFunction<TInput, TResult>(name: string, input: TInput): Promise<TResult> {
  try {
    const callable = httpsCallable<TInput, TResult>(getFirebaseFunctions(), name);
    const response = await callable(input);
    return response.data;
  } catch (error) {
    throw normalizeError(error);
  }
}

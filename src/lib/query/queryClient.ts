import { QueryClient } from '@tanstack/react-query';

import { ERROR_CODES } from '@shared/constants/errors';

import { normalizeError } from '@/lib/errors/normalizeError';

const NO_RETRY_CODES = new Set<string>([
  ERROR_CODES.VALIDATION_ERROR,
  ERROR_CODES.UNAUTHENTICATED,
  ERROR_CODES.FORBIDDEN,
  ERROR_CODES.ACCOUNT_DISABLED,
  ERROR_CODES.PROFILE_NOT_FOUND,
  ERROR_CODES.INVALID_CREDENTIALS,
  ERROR_CODES.INVALID_CURRENT_PASSWORD,
  ERROR_CODES.PASSWORD_CHANGE_NOT_REQUIRED,
  ERROR_CODES.PASSWORD_UNCHANGED,
  ERROR_CODES.OWNER_EMAIL_IN_USE,
  ERROR_CODES.OWNER_HAS_PGS,
  ERROR_CODES.OWNER_NOT_FOUND,
  ERROR_CODES.OWNER_TARGET_INVALID,
  ERROR_CODES.PG_NOT_FOUND,
  ERROR_CODES.PG_ARCHIVED,
  ERROR_CODES.FLOOR_NOT_FOUND,
  ERROR_CODES.FLOOR_HAS_ROOMS,
  ERROR_CODES.ROOM_NOT_FOUND,
  ERROR_CODES.ROOM_NUMBER_IN_USE,
  ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
  ERROR_CODES.TENANT_NOT_FOUND,
  ERROR_CODES.TENANT_NOT_ACTIVE,
  ERROR_CODES.BED_NOT_AVAILABLE,
  ERROR_CODES.BILL_NOT_FOUND,
  ERROR_CODES.BILL_NOT_PAYABLE,
  ERROR_CODES.PAYMENT_EXCEEDS_BALANCE,
  ERROR_CODES.ADJUSTMENT_INVALID,
  ERROR_CODES.CHECKOUT_INVALID,
  ERROR_CODES.RECEIPT_NOT_FOUND,
  ERROR_CODES.CONFIGURATION_ERROR,
]);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          const normalized = normalizeError(error);
          if (NO_RETRY_CODES.has(normalized.code)) {
            return false;
          }
          return failureCount < 2;
        },
        retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 8_000),
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export const queryClient = createQueryClient();

import { createContext } from 'react';

import type { PgSummary } from '@shared/types/pg';

import type { AppError } from '@/lib/errors/app-error';

export interface PgContextValue {
  pgs: PgSummary[];
  activePgs: PgSummary[];
  selectedPgId: string | null;
  selectedPg: PgSummary | null;
  isLoading: boolean;
  error: AppError | null;
  selectPg: (pgId: string) => void;
  refreshPgs: () => void;
}

export const PgContext = createContext<PgContextValue | undefined>(undefined);

import type { OwnerSummary } from '@shared/types/auth';
import type { PgSummary } from '@shared/types/pg';

export interface OwnerWithPgs extends OwnerSummary {
  pgs: PgSummary[];
}

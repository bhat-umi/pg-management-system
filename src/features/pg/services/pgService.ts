import { ERROR_CODES } from '@shared/constants/errors';
import {
  createPgCallableSchema,
  createPgFormSchema,
  updateFloorCountCallableSchema,
  updatePgCallableSchema,
  updatePgFormSchema,
  updatePgSettingsCallableSchema,
  type CreatePgFormInput,
  type PgSettingsInput,
  type UpdatePgFormInput,
} from '@shared/schemas/pg';
import type { PgDetails, PgSummary } from '@shared/types/pg';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type { PgRepository } from '../repositories/pgRepository.interface';

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function selectedPgStorageKey(uid: string): string {
  return `pgm:selectedPg:${uid}`;
}

export function getActivePgs(pgs: PgSummary[]): PgSummary[] {
  return pgs.filter((pg) => pg.status === 'active');
}

/**
 * Pick the stored PG when it is still an active membership. Otherwise use the
 * first active PG. A missing or archived stored ID never becomes the selection.
 */
export function resolveSelectedPgId(pgs: PgSummary[], persistedId: string | null): string | null {
  const active = getActivePgs(pgs);
  if (active.length === 0) {
    return null;
  }

  if (persistedId && active.some((pg) => pg.id === persistedId)) {
    return persistedId;
  }

  return active[0]?.id ?? null;
}

export class PgService {
  constructor(
    private readonly repository: PgRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listByIds(ids: string[]): Promise<PgSummary[]> {
    if (ids.length === 0) {
      return [];
    }

    try {
      const pgs = await this.repository.listByIds(ids);
      return [...pgs].sort((left, right) => left.name.localeCompare(right.name));
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async getDetails(pgId: string): Promise<PgDetails> {
    const parsed = updateFloorCountCallableSchema.pick({ pgId: true }).safeParse({ pgId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      return await this.repository.getById(parsed.data.pgId);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async createPg(input: CreatePgFormInput): Promise<PgDetails> {
    const parsed = createPgFormSchema.safeParse(input);
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    const command = createPgCallableSchema.safeParse({
      ...parsed.data,
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!command.success) {
      throw validationError(zodFieldErrors(command.error));
    }

    try {
      const result = await this.repository.createPg(command.data);
      return result.pg;
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updatePg(pgId: string, input: UpdatePgFormInput): Promise<PgDetails> {
    const parsed = updatePgCallableSchema.safeParse({ ...input, pgId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    const formParsed = updatePgFormSchema.safeParse(input);
    if (!formParsed.success) {
      throw validationError(zodFieldErrors(formParsed.error));
    }

    try {
      const result = await this.repository.updatePg({
        ...formParsed.data,
        pgId: parsed.data.pgId,
      });
      return result.pg;
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updateFloorCount(pgId: string, floorCount: number): Promise<PgDetails> {
    const parsed = updateFloorCountCallableSchema.safeParse({ pgId, floorCount });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const result = await this.repository.updateFloorCount(parsed.data);
      return result.pg;
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updatePgSettings(pgId: string, settings: PgSettingsInput): Promise<PgDetails> {
    const parsed = updatePgSettingsCallableSchema.safeParse({ pgId, settings });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const result = await this.repository.updatePgSettings(parsed.data);
      return result.pg;
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

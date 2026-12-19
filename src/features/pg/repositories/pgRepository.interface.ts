import type { CreatePgFormInput, PgSettingsInput, UpdatePgFormInput } from '@shared/schemas/pg';
import type {
  CreatePgResult,
  PgDetails,
  PgSummary,
  UpdateFloorCountResult,
  UpdatePgResult,
  UpdatePgSettingsResult,
} from '@shared/types/pg';

export interface CreatePgCommand extends CreatePgFormInput {
  idempotencyKey: string;
}

export interface UpdatePgCommand extends UpdatePgFormInput {
  pgId: string;
}

export interface UpdateFloorCountCommand {
  pgId: string;
  floorCount: number;
}

export interface UpdatePgSettingsCommand {
  pgId: string;
  settings: PgSettingsInput;
}

export interface PgRepository {
  listByIds(ids: string[]): Promise<PgSummary[]>;
  getById(pgId: string): Promise<PgDetails>;
  createPg(input: CreatePgCommand): Promise<CreatePgResult>;
  updatePg(input: UpdatePgCommand): Promise<UpdatePgResult>;
  updateFloorCount(input: UpdateFloorCountCommand): Promise<UpdateFloorCountResult>;
  updatePgSettings(input: UpdatePgSettingsCommand): Promise<UpdatePgSettingsResult>;
}

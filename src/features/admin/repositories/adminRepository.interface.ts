import type { CreateOwnerInput, UpdateOwnerInput } from '@shared/schemas/auth';
import type {
  CreateOwnerResult,
  DeleteOwnerResult,
  OwnerSummary,
  ReissueTemporaryPasswordResult,
  UpdateOwnerResult,
} from '@shared/types/auth';
import type { PgSummary } from '@shared/types/pg';

export interface CreateOwnerCommand extends CreateOwnerInput {
  idempotencyKey: string;
}

export interface UpdateOwnerCommand extends UpdateOwnerInput {
  uid: string;
}

export interface AdminRepository {
  listOwners(): Promise<OwnerSummary[]>;
  listPgs(): Promise<PgSummary[]>;
  createOwner(input: CreateOwnerCommand): Promise<CreateOwnerResult>;
  updateOwner(input: UpdateOwnerCommand): Promise<UpdateOwnerResult>;
  disableOwner(uid: string): Promise<UpdateOwnerResult>;
  enableOwner(uid: string): Promise<UpdateOwnerResult>;
  deleteOwner(uid: string): Promise<DeleteOwnerResult>;
  reissueTemporaryPassword(uid: string): Promise<ReissueTemporaryPasswordResult>;
}

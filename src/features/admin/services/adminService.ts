import { ERROR_CODES } from '@shared/constants/errors';
import {
  createOwnerSchema,
  ownerUidCallableSchema,
  updateOwnerCallableSchema,
  type CreateOwnerInput,
  type UpdateOwnerInput,
} from '@shared/schemas/auth';
import type {
  CreateOwnerResult,
  DeleteOwnerResult,
  ReissueTemporaryPasswordResult,
  UpdateOwnerResult,
} from '@shared/types/auth';
import type { PgSummary } from '@shared/types/pg';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type {
  AdminRepository,
  CreateOwnerCommand,
  UpdateOwnerCommand,
} from '../repositories/adminRepository.interface';
import type { OwnerWithPgs } from '../types';

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // Fallback for older browsers. The server still validates the UUID format.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export class AdminService {
  constructor(
    private readonly repository: AdminRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listOverview(): Promise<OwnerWithPgs[]> {
    return this.run(async () => {
      const [owners, pgs] = await Promise.all([
        this.repository.listOwners(),
        this.repository.listPgs(),
      ]);

      const ownersById = new Map<string, OwnerWithPgs>();
      for (const owner of owners) {
        ownersById.set(owner.uid, { ...owner, pgs: [] });
      }

      for (const pg of pgs) {
        const owner = ownersById.get(pg.ownerId);
        if (owner) {
          owner.pgs.push(pg);
        }
      }

      return Array.from(ownersById.values());
    });
  }

  async listPgs(): Promise<PgSummary[]> {
    return this.run(() => this.repository.listPgs());
  }

  async createOwner(input: CreateOwnerInput): Promise<CreateOwnerResult> {
    const parsed = createOwnerSchema.safeParse(input);
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    const command: CreateOwnerCommand = {
      displayName: parsed.data.displayName.trim(),
      email: parsed.data.email.trim().toLowerCase(),
      phone: parsed.data.phone.trim(),
      idempotencyKey: this.createIdempotencyKey(),
    };

    return this.run(() => this.repository.createOwner(command));
  }

  async updateOwner(uid: string, input: UpdateOwnerInput): Promise<UpdateOwnerResult> {
    const parsed = updateOwnerCallableSchema.safeParse({ ...input, uid });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    const command: UpdateOwnerCommand = {
      uid: parsed.data.uid,
      displayName: parsed.data.displayName.trim(),
      email: parsed.data.email.trim().toLowerCase(),
      phone: parsed.data.phone.trim(),
    };

    return this.run(() => this.repository.updateOwner(command));
  }

  async disableOwner(uid: string): Promise<UpdateOwnerResult> {
    const validUid = this.parseUid(uid);
    return this.run(() => this.repository.disableOwner(validUid));
  }

  async enableOwner(uid: string): Promise<UpdateOwnerResult> {
    const validUid = this.parseUid(uid);
    return this.run(() => this.repository.enableOwner(validUid));
  }

  async deleteOwner(uid: string): Promise<DeleteOwnerResult> {
    const validUid = this.parseUid(uid);
    return this.run(() => this.repository.deleteOwner(validUid));
  }

  async reissueTemporaryPassword(uid: string): Promise<ReissueTemporaryPasswordResult> {
    const validUid = this.parseUid(uid);
    return this.run(() => this.repository.reissueTemporaryPassword(validUid));
  }

  private parseUid(uid: string): string {
    const parsed = ownerUidCallableSchema.safeParse({ uid });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    return parsed.data.uid;
  }

  private async run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

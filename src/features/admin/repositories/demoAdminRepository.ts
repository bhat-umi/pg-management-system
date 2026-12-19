import type { AccountStatus } from '@shared/constants/auth';
import { ERROR_CODES } from '@shared/constants/errors';
import type {
  CreateOwnerResult,
  DeleteOwnerResult,
  OwnerSummary,
  ReissueTemporaryPasswordResult,
  UpdateOwnerResult,
  UserProfile,
} from '@shared/types/auth';
import type { PgSummary } from '@shared/types/pg';

import { AppError } from '@/lib/errors/app-error';
import { getDemoDb, newDemoId, updateDemoDb } from '@/lib/demo/store';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  AdminRepository,
  CreateOwnerCommand,
  UpdateOwnerCommand,
} from './adminRepository.interface';

function toOwnerSummary(user: UserProfile): OwnerSummary {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    phone: user.phone,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    pgIds: [...user.pgIds],
    createdAt: user.createdAt,
  };
}

function toPgSummary(pg: ReturnType<typeof getDemoDb>['pgs'][number]): PgSummary {
  return {
    id: pg.id,
    name: pg.name,
    ownerId: pg.ownerId,
    ownerName: pg.ownerName,
    ownerEmail: pg.ownerEmail,
    status: pg.status,
    floorCount: pg.floorCount,
    createdAt: pg.createdAt,
  };
}

function findOwner(uid: string): UserProfile {
  const owner = getDemoDb().users.find((user) => user.uid === uid);
  if (!owner || owner.role !== 'pg_owner') {
    throw new AppError(ERROR_CODES.OWNER_NOT_FOUND, 'This owner account no longer exists.');
  }
  return owner;
}

export const demoAdminRepository: AdminRepository = {
  async listOwners() {
    return getDemoDb()
      .users.filter((user) => user.role === 'pg_owner')
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      .map((user) => toOwnerSummary(clone(user)));
  },

  async listPgs() {
    return getDemoDb()
      .pgs.slice()
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      .map((pg) => toPgSummary(clone(pg)));
  },

  async createOwner(input: CreateOwnerCommand): Promise<CreateOwnerResult> {
    return updateDemoDb((db) => {
      if (db.users.some((user) => user.email.toLowerCase() === input.email.toLowerCase())) {
        throw new AppError(
          ERROR_CODES.OWNER_EMAIL_IN_USE,
          'An account already uses this email address.',
        );
      }
      const now = nowIso();
      const temporaryPassword = `DemoTemp#${Math.floor(100000 + Math.random() * 900000)}`;
      const owner: UserProfile = {
        uid: newDemoId('owner'),
        email: input.email,
        displayName: input.displayName,
        phone: input.phone,
        role: 'pg_owner',
        status: 'active',
        mustChangePassword: true,
        pgIds: [],
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(owner);
      return { owner: toOwnerSummary(clone(owner)), temporaryPassword };
    });
  },

  async updateOwner(input: UpdateOwnerCommand): Promise<UpdateOwnerResult> {
    return updateDemoDb((db) => {
      const owner = db.users.find((user) => user.uid === input.uid);
      if (!owner || owner.role !== 'pg_owner') {
        throw new AppError(ERROR_CODES.OWNER_NOT_FOUND, 'This owner account no longer exists.');
      }
      if (
        db.users.some(
          (user) =>
            user.uid !== input.uid && user.email.toLowerCase() === input.email.toLowerCase(),
        )
      ) {
        throw new AppError(
          ERROR_CODES.OWNER_EMAIL_IN_USE,
          'An account already uses this email address.',
        );
      }
      owner.email = input.email;
      owner.displayName = input.displayName;
      owner.phone = input.phone;
      owner.updatedAt = nowIso();
      for (const pg of db.pgs.filter((item) => item.ownerId === owner.uid)) {
        pg.ownerName = owner.displayName;
        pg.ownerEmail = owner.email;
      }
      return { owner: toOwnerSummary(clone(owner)) };
    });
  },

  async disableOwner(uid: string): Promise<UpdateOwnerResult> {
    return updateDemoDb(() => {
      const owner = findOwner(uid);
      owner.status = 'disabled' satisfies AccountStatus;
      owner.updatedAt = nowIso();
      return { owner: toOwnerSummary(clone(owner)) };
    });
  },

  async enableOwner(uid: string): Promise<UpdateOwnerResult> {
    return updateDemoDb(() => {
      const owner = findOwner(uid);
      owner.status = 'active';
      owner.updatedAt = nowIso();
      return { owner: toOwnerSummary(clone(owner)) };
    });
  },

  async deleteOwner(uid: string): Promise<DeleteOwnerResult> {
    return updateDemoDb((db) => {
      findOwner(uid);
      if (db.pgs.some((pg) => pg.ownerId === uid)) {
        throw new AppError(
          ERROR_CODES.OWNER_HAS_PGS,
          'Delete the owner’s PGs before deleting the owner.',
        );
      }
      db.users = db.users.filter((user) => user.uid !== uid);
      return { uid };
    });
  },

  async reissueTemporaryPassword(uid: string): Promise<ReissueTemporaryPasswordResult> {
    return updateDemoDb(() => {
      const owner = findOwner(uid);
      owner.mustChangePassword = true;
      owner.updatedAt = nowIso();
      return {
        owner: toOwnerSummary(clone(owner)),
        temporaryPassword: `DemoTemp#${Math.floor(100000 + Math.random() * 900000)}`,
      };
    });
  },
};

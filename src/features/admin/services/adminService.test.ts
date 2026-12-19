import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import type {
  CreateOwnerResult,
  DeleteOwnerResult,
  OwnerSummary,
  ReissueTemporaryPasswordResult,
  UpdateOwnerResult,
} from '@shared/types/auth';
import type { PgSummary } from '@shared/types/pg';

import { makeOwner, makePg } from '@/test/fixtures';

import type {
  AdminRepository,
  CreateOwnerCommand,
  UpdateOwnerCommand,
} from '../repositories/adminRepository.interface';
import { AdminService } from './adminService';

interface FakeAdminRepository extends AdminRepository {
  listOwners: ReturnType<typeof vi.fn<() => Promise<OwnerSummary[]>>>;
  listPgs: ReturnType<typeof vi.fn<() => Promise<PgSummary[]>>>;
  createOwner: ReturnType<typeof vi.fn<(input: CreateOwnerCommand) => Promise<CreateOwnerResult>>>;
  updateOwner: ReturnType<typeof vi.fn<(input: UpdateOwnerCommand) => Promise<UpdateOwnerResult>>>;
  disableOwner: ReturnType<typeof vi.fn<(uid: string) => Promise<UpdateOwnerResult>>>;
  enableOwner: ReturnType<typeof vi.fn<(uid: string) => Promise<UpdateOwnerResult>>>;
  deleteOwner: ReturnType<typeof vi.fn<(uid: string) => Promise<DeleteOwnerResult>>>;
  reissueTemporaryPassword: ReturnType<
    typeof vi.fn<(uid: string) => Promise<ReissueTemporaryPasswordResult>>
  >;
}

function makeRepository(): FakeAdminRepository {
  return {
    listOwners: vi.fn(async () => []),
    listPgs: vi.fn(async () => []),
    createOwner: vi.fn(async () => ({ owner: makeOwner(), temporaryPassword: 'Temp#Pass123' })),
    updateOwner: vi.fn(async () => ({ owner: makeOwner() })),
    disableOwner: vi.fn(async () => ({ owner: makeOwner({ status: 'disabled' }) })),
    enableOwner: vi.fn(async () => ({ owner: makeOwner({ status: 'active' }) })),
    deleteOwner: vi.fn(async (uid: string) => ({ uid })),
    reissueTemporaryPassword: vi.fn(async () => ({
      owner: makeOwner(),
      temporaryPassword: 'Temp#Pass456',
    })),
  };
}

const IDEMPOTENCY_KEY = '11111111-1111-4111-8111-111111111111';

describe('AdminService', () => {
  let repository: FakeAdminRepository;
  let service: AdminService;

  beforeEach(() => {
    repository = makeRepository();
    service = new AdminService(repository, () => IDEMPOTENCY_KEY);
  });

  it('groups PGs under their owners and ignores PGs with no matching owner', async () => {
    repository.listOwners.mockResolvedValueOnce([
      makeOwner({ uid: 'owner-1', displayName: 'Asha Rao' }),
      makeOwner({ uid: 'owner-2', email: 'second@example.com', displayName: 'Vikram Shah' }),
    ]);
    repository.listPgs.mockResolvedValueOnce([
      makePg({ id: 'pg-1', ownerId: 'owner-1', name: 'Sunrise PG' }),
      makePg({ id: 'pg-2', ownerId: 'owner-1', name: 'Lake View PG' }),
      makePg({ id: 'pg-orphan', ownerId: 'missing-owner', name: 'Orphan PG' }),
    ]);

    const result = await service.listOverview();

    expect(result).toHaveLength(2);
    expect(result[0]?.pgs.map((pg) => pg.id)).toEqual(['pg-1', 'pg-2']);
    expect(result[1]?.pgs).toEqual([]);
  });

  it('normalizes owner fields and sends an idempotency key when creating an owner', async () => {
    repository.createOwner.mockResolvedValueOnce({
      owner: makeOwner(),
      temporaryPassword: 'Temp#Pass123',
    });

    const result = await service.createOwner({
      displayName: '  Asha Rao  ',
      email: 'Owner@Example.COM',
      phone: ' +919876543210 ',
    });

    expect(repository.createOwner).toHaveBeenCalledWith({
      displayName: 'Asha Rao',
      email: 'owner@example.com',
      phone: '+919876543210',
      idempotencyKey: IDEMPOTENCY_KEY,
    });
    expect(result.temporaryPassword).toBe('Temp#Pass123');
  });

  it('rejects an invalid owner email before calling the backend', async () => {
    await expect(
      service.createOwner({ displayName: 'Asha Rao', email: 'not-an-email', phone: '' }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { email: expect.any(String) },
    });

    expect(repository.createOwner).not.toHaveBeenCalled();
  });

  it('passes the UID when disabling an owner and returns the mapped result', async () => {
    const result = await service.disableOwner('owner-1');

    expect(repository.disableOwner).toHaveBeenCalledWith('owner-1');
    expect(result.owner.status).toBe('disabled');
  });

  it('rejects an empty owner UID before calling the backend', async () => {
    await expect(service.deleteOwner('')).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
    });

    expect(repository.deleteOwner).not.toHaveBeenCalled();
  });
});

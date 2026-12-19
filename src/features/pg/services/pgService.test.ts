import { describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import type { PgSettingsInput } from '@shared/schemas/pg';
import type {
  CreatePgResult,
  PgDetails,
  PgSummary,
  UpdateFloorCountResult,
  UpdatePgResult,
  UpdatePgSettingsResult,
} from '@shared/types/pg';

import { makePg, makePgDetails } from '@/test/fixtures';

import type {
  CreatePgCommand,
  PgRepository,
  UpdateFloorCountCommand,
  UpdatePgCommand,
  UpdatePgSettingsCommand,
} from '../repositories/pgRepository.interface';
import { PgService, getActivePgs, resolveSelectedPgId } from './pgService';

interface FakePgRepository extends PgRepository {
  listByIds: ReturnType<typeof vi.fn<(ids: string[]) => Promise<PgSummary[]>>>;
  getById: ReturnType<typeof vi.fn<(pgId: string) => Promise<PgDetails>>>;
  createPg: ReturnType<typeof vi.fn<(input: CreatePgCommand) => Promise<CreatePgResult>>>;
  updatePg: ReturnType<typeof vi.fn<(input: UpdatePgCommand) => Promise<UpdatePgResult>>>;
  updateFloorCount: ReturnType<
    typeof vi.fn<(input: UpdateFloorCountCommand) => Promise<UpdateFloorCountResult>>
  >;
  updatePgSettings: ReturnType<
    typeof vi.fn<(input: UpdatePgSettingsCommand) => Promise<UpdatePgSettingsResult>>
  >;
}

function makeRepository(): FakePgRepository {
  return {
    listByIds: vi.fn(async () => []),
    getById: vi.fn(async () => makePgDetails()),
    createPg: vi.fn(async () => ({ pg: makePgDetails() })),
    updatePg: vi.fn(async () => ({ pg: makePgDetails() })),
    updateFloorCount: vi.fn(async () => ({ pg: makePgDetails() })),
    updatePgSettings: vi.fn(async () => ({ pg: makePgDetails() })),
  };
}

const IDEMPOTENCY_KEY = '22222222-2222-4222-8222-222222222222';

describe('resolveSelectedPgId', () => {
  const pgs = [
    makePg({ id: 'pg-b', name: 'B Wing PG' }),
    makePg({ id: 'pg-archived', name: 'Old PG', status: 'archived' }),
    makePg({ id: 'pg-c', name: 'C Wing PG' }),
  ];

  it('keeps a stored active PG', () => {
    expect(resolveSelectedPgId(pgs, 'pg-c')).toBe('pg-c');
  });

  it('falls back to the first active PG when the stored one is archived', () => {
    expect(resolveSelectedPgId(pgs, 'pg-archived')).toBe('pg-b');
  });

  it('falls back to the first active PG when the stored one is not a member', () => {
    expect(resolveSelectedPgId(pgs, 'pg-unknown')).toBe('pg-b');
  });

  it('returns null when no active PG exists', () => {
    expect(resolveSelectedPgId([makePg({ status: 'archived' })], 'pg-1')).toBeNull();
    expect(resolveSelectedPgId([], null)).toBeNull();
  });

  it('only returns active PGs from getActivePgs', () => {
    expect(getActivePgs(pgs).map((pg) => pg.id)).toEqual(['pg-b', 'pg-c']);
  });
});

describe('PgService', () => {
  it('returns an empty list without reading when there are no PG IDs', async () => {
    const repository = makeRepository();
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    await expect(service.listByIds([])).resolves.toEqual([]);
    expect(repository.listByIds).not.toHaveBeenCalled();
  });

  it('sorts PGs by name', async () => {
    const repository = makeRepository();
    repository.listByIds.mockResolvedValueOnce([
      makePg({ id: 'pg-b', name: 'B Wing PG' }),
      makePg({ id: 'pg-a', name: 'A Wing PG' }),
    ]);
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    const result = await service.listByIds(['pg-b', 'pg-a']);
    expect(result.map((pg) => pg.name)).toEqual(['A Wing PG', 'B Wing PG']);
  });

  it('normalizes PG fields and sends an idempotency key when creating a PG', async () => {
    const repository = makeRepository();
    const pg = makePgDetails({ id: 'pg-new', name: 'Lake View PG' });
    repository.createPg.mockResolvedValueOnce({ pg });
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    const result = await service.createPg({
      name: '  Lake View PG  ',
      contactNumber: ' +919876543210 ',
      floorCount: 2,
      address: {
        line1: '  12 Lake Road ',
        line2: '',
        city: ' Bengaluru ',
        state: ' Karnataka ',
        pincode: ' 560001 ',
        country: 'India',
      },
    });

    expect(repository.createPg).toHaveBeenCalledWith({
      name: 'Lake View PG',
      contactNumber: '+919876543210',
      floorCount: 2,
      address: {
        line1: '12 Lake Road',
        line2: '',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
        country: 'India',
      },
      idempotencyKey: IDEMPOTENCY_KEY,
    });
    expect(result).toEqual(pg);
  });

  it('rejects an invalid pincode before calling the backend', async () => {
    const repository = makeRepository();
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.createPg({
        name: 'Sunrise PG',
        contactNumber: '+919876543210',
        floorCount: 1,
        address: {
          line1: '12 Lake Road',
          line2: '',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '12',
          country: 'India',
        },
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { 'address.pincode': expect.any(String) },
    });

    expect(repository.createPg).not.toHaveBeenCalled();
  });

  it('updates the floor count and returns the updated PG', async () => {
    const repository = makeRepository();
    const pg = makePgDetails({ floorCount: 3 });
    repository.updateFloorCount.mockResolvedValueOnce({ pg });
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    const result = await service.updateFloorCount('pg-1', 3);

    expect(repository.updateFloorCount).toHaveBeenCalledWith({ pgId: 'pg-1', floorCount: 3 });
    expect(result.floorCount).toBe(3);
  });

  it('rejects a floor count below one before calling the backend', async () => {
    const repository = makeRepository();
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    await expect(service.updateFloorCount('pg-1', 0)).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { floorCount: expect.any(String) },
    });
    expect(repository.updateFloorCount).not.toHaveBeenCalled();
  });

  it('rejects unsorted reminder days before calling the backend', async () => {
    const repository = makeRepository();
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.updatePgSettings('pg-1', {
        timezone: 'Asia/Kolkata',
        rentDueDay: 5,
        remindersEnabled: true,
        reminderDaysBefore: [3, 1, 0],
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { 'settings.reminderDaysBefore': expect.any(String) },
    });
    expect(repository.updatePgSettings).not.toHaveBeenCalled();
  });

  it('sends valid settings to the backend', async () => {
    const repository = makeRepository();
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);
    const settings: PgSettingsInput = {
      timezone: 'Asia/Kolkata',
      rentDueDay: 7,
      remindersEnabled: false,
      reminderDaysBefore: [0, 2, 5],
    };

    await service.updatePgSettings('pg-1', settings);

    expect(repository.updatePgSettings).toHaveBeenCalledWith({ pgId: 'pg-1', settings });
  });

  it('rejects an empty PG ID when loading details', async () => {
    const repository = makeRepository();
    const service = new PgService(repository, () => IDEMPOTENCY_KEY);

    await expect(service.getDetails('')).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
    });
    expect(repository.getById).not.toHaveBeenCalled();
  });
});

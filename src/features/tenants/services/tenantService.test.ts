import { describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import type {
  AdjustRentBillResult,
  CheckoutTenantResult,
  CreateTenantResult,
  EnsureRentBillsResult,
  RentBillDetails,
  TenantDetails,
  UpdateTenantResult,
} from '@shared/types/billing';

import { AppError } from '@/lib/errors/app-error';
import { makeBill, makeCheckout, makeTenant } from '@/test/fixtures';

import type {
  AdjustRentBillCommand,
  CheckoutTenantCommand,
  CreateTenantCommand,
  EnsureRentBillsCommand,
  TenantRepository,
  UpdateTenantCommand,
} from '../repositories/tenantRepository.interface';
import { TenantService, filterTenantsBySearch } from './tenantService';

const IDEMPOTENCY_KEY = '44444444-4444-4444-8444-444444444444';

function makeRepository() {
  return {
    listActiveTenants: vi.fn(async () => [] as TenantDetails[]),
    getTenant: vi.fn(async () => makeTenant()),
    createTenant: vi.fn(async (_input: CreateTenantCommand): Promise<CreateTenantResult> => ({
      tenant: makeTenant(),
      bill: makeBill(),
    })),
    updateTenant: vi.fn(async (_input: UpdateTenantCommand): Promise<UpdateTenantResult> => ({
      tenant: makeTenant(),
    })),
    checkoutTenant: vi.fn(async (_input: CheckoutTenantCommand): Promise<CheckoutTenantResult> => ({
      tenant: makeTenant({ status: 'checked_out' }),
      checkout: makeCheckout(),
    })),
    listBillsForMonth: vi.fn(async () => [] as RentBillDetails[]),
    listBillsForTenant: vi.fn(async () => [] as RentBillDetails[]),
    listOpenBills: vi.fn(async () => [] as RentBillDetails[]),
    ensureRentBills: vi.fn(
      async (_input: EnsureRentBillsCommand): Promise<EnsureRentBillsResult> => ({
        created: 0,
        bills: [],
      }),
    ),
    adjustRentBill: vi.fn(async (input: AdjustRentBillCommand): Promise<AdjustRentBillResult> => ({
      bill: makeBill({
        adjustments: [
          {
            id: 'adj-1',
            label: input.label,
            amountPaise: input.amountPaise,
            reason: input.reason,
            createdAt: '2026-12-19T10:00:00.000Z',
            createdBy: 'owner-1',
          },
        ],
      }),
    })),
  } satisfies TenantRepository;
}

const VALID_TENANT = {
  fullName: 'Neha Rao',
  phone: '+919876543210',
  email: 'Neha@Example.com',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContactRelation: '',
  depositRupees: '10000',
  bedId: 'room-1_b1',
  joiningDate: '2026-12-19',
};

describe('TenantService', () => {
  it('filters tenants by name and phone digits', () => {
    const tenants = [
      makeTenant({ id: 't1', fullName: 'Aarav Sharma', phone: '+919876543210' }),
      makeTenant({ id: 't2', fullName: 'Diya Patel', phone: '+919812345678' }),
    ];
    expect(filterTenantsBySearch(tenants, 'diya').map((item) => item.id)).toEqual(['t2']);
    expect(filterTenantsBySearch(tenants, '98765').map((item) => item.id)).toEqual(['t1']);
    expect(filterTenantsBySearch(tenants, '  ')).toHaveLength(2);
  });

  it('searches active tenants for one PG', async () => {
    const repository = makeRepository();
    repository.listActiveTenants.mockResolvedValueOnce([
      makeTenant({ id: 't2', fullName: 'Diya Patel', phone: '+919812345678' }),
      makeTenant({ id: 't1', fullName: 'Aarav Sharma', phone: '+919876543210' }),
    ]);
    const service = new TenantService(repository);

    const result = await service.listActiveTenants('pg-1', '98765');

    expect(repository.listActiveTenants).toHaveBeenCalledWith('pg-1');
    expect(result.map((item) => item.id)).toEqual(['t1']);
  });

  it('creates a tenant with paise deposit, clean email, and idempotency key', async () => {
    const repository = makeRepository();
    const service = new TenantService(repository, () => IDEMPOTENCY_KEY);

    await service.createTenant('pg-1', VALID_TENANT);

    expect(repository.createTenant).toHaveBeenCalledWith({
      pgId: 'pg-1',
      bedId: 'room-1_b1',
      fullName: 'Neha Rao',
      phone: '+919876543210',
      email: 'neha@example.com',
      emergencyContact: null,
      joiningDate: '2026-12-19',
      depositReceivedPaise: 1_000_000,
      idempotencyKey: IDEMPOTENCY_KEY,
    });
  });

  it('rejects a tenant without a bed before calling the repository', async () => {
    const repository = makeRepository();
    const service = new TenantService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.createTenant('pg-1', { ...VALID_TENANT, bedId: '' }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { bedId: expect.any(String) },
    });
    expect(repository.createTenant).not.toHaveBeenCalled();
  });

  it('maps checkout amounts and deductions to paise', async () => {
    const repository = makeRepository();
    const service = new TenantService(repository, () => IDEMPOTENCY_KEY);

    await service.checkoutTenant('pg-1', 'tenant-1', {
      checkoutDate: '2026-12-19',
      rentPaidFromDepositRupees: '2500.50',
      deductionRupees: '500',
      deductionNote: 'Cleaning',
      refundMethod: 'upi',
      refundReference: 'UPI123',
    });

    expect(repository.checkoutTenant).toHaveBeenCalledWith({
      pgId: 'pg-1',
      tenantId: 'tenant-1',
      checkoutDate: '2026-12-19',
      rentPaidFromDepositPaise: 250_050,
      deductions: [{ label: 'Cleaning', amountPaise: 50_000, note: null }],
      refundMethod: 'upi',
      refundReference: 'UPI123',
    });
  });

  it('signs discounts negative and extra charges positive', async () => {
    const repository = makeRepository();
    const service = new TenantService(repository, () => IDEMPOTENCY_KEY);

    await service.adjustRentBill('pg-1', 'bill-1', {
      mode: 'discount',
      label: 'Partial month',
      amountRupees: '500',
      reason: 'Joined mid-month',
    });
    expect(repository.adjustRentBill).toHaveBeenLastCalledWith({
      pgId: 'pg-1',
      billId: 'bill-1',
      label: 'Partial month',
      amountPaise: -50_000,
      reason: 'Joined mid-month',
    });

    await service.adjustRentBill('pg-1', 'bill-1', {
      mode: 'extra',
      label: 'Extra mattress',
      amountRupees: '300',
      reason: 'Extra furniture',
    });
    expect(repository.adjustRentBill).toHaveBeenLastCalledWith({
      pgId: 'pg-1',
      billId: 'bill-1',
      label: 'Extra mattress',
      amountPaise: 30_000,
      reason: 'Extra furniture',
    });
  });

  it('rejects an invalid billing month for bill generation', async () => {
    const repository = makeRepository();
    const service = new TenantService(repository, () => IDEMPOTENCY_KEY);

    await expect(service.ensureRentBills('pg-1', '2026-13')).rejects.toBeInstanceOf(AppError);
    expect(repository.ensureRentBills).not.toHaveBeenCalled();
  });
});

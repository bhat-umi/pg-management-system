import { ERROR_CODES } from '@shared/constants/errors';
import {
  adjustRentBillCallableSchema,
  adjustRentBillFormSchema,
  checkoutTenantCallableSchema,
  checkoutTenantFormSchema,
  createTenantCallableSchema,
  createTenantFormSchema,
  emergencyContactFromForm,
  ensureRentBillsCallableSchema,
  updateTenantCallableSchema,
  updateTenantFormSchema,
  type AdjustRentBillFormInput,
  type CheckoutTenantFormInput,
  type CreateTenantFormInput,
  type UpdateTenantFormInput,
} from '@shared/schemas/billing';
import type {
  AdjustRentBillResult,
  CheckoutTenantResult,
  CreateTenantResult,
  EnsureRentBillsResult,
  RentBillDetails,
  TenantDetails,
  UpdateTenantResult,
} from '@shared/types/billing';
import { billingMonthSchema } from '@shared/schemas/billing';
import { parseRupeesToPaise } from '@shared/utils/pg';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type { TenantRepository } from '../repositories/tenantRepository.interface';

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

function normaliseEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email === '' ? null : email;
}

function compareRoomNumbers(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

export function filterTenantsBySearch(tenants: TenantDetails[], search: string): TenantDetails[] {
  const term = search.trim().toLowerCase();
  if (term === '') {
    return tenants;
  }
  const digits = term.replace(/\D/g, '');
  return tenants.filter((tenant) => {
    if (tenant.fullName.toLowerCase().includes(term)) {
      return true;
    }
    if (tenant.phone.toLowerCase().includes(term)) {
      return true;
    }
    return digits !== '' && tenant.phone.replace(/\D/g, '').includes(digits);
  });
}

export class TenantService {
  constructor(
    private readonly repository: TenantRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listActiveTenants(pgId: string, search = ''): Promise<TenantDetails[]> {
    return this.run(async () => {
      const tenants = await this.repository.listActiveTenants(pgId);
      return filterTenantsBySearch(tenants, search).sort((left, right) =>
        left.fullName.localeCompare(right.fullName),
      );
    });
  }

  async getTenant(pgId: string, tenantId: string): Promise<TenantDetails> {
    return this.run(() => this.repository.getTenant(pgId, tenantId));
  }

  async createTenant(pgId: string, input: CreateTenantFormInput): Promise<CreateTenantResult> {
    const form = createTenantFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const depositReceivedPaise = parseRupeesToPaise(form.data.depositRupees);
    const parsed = createTenantCallableSchema.safeParse({
      pgId,
      bedId: form.data.bedId,
      fullName: form.data.fullName,
      phone: form.data.phone,
      email: normaliseEmail(form.data.email),
      emergencyContact: emergencyContactFromForm(form.data),
      joiningDate: form.data.joiningDate,
      depositReceivedPaise: depositReceivedPaise ?? 0,
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    return this.run(() => this.repository.createTenant(parsed.data));
  }

  async updateTenant(
    pgId: string,
    tenantId: string,
    input: UpdateTenantFormInput,
  ): Promise<UpdateTenantResult> {
    const form = updateTenantFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const depositReceivedPaise = parseRupeesToPaise(form.data.depositRupees);
    const parsed = updateTenantCallableSchema.safeParse({
      pgId,
      tenantId,
      fullName: form.data.fullName,
      phone: form.data.phone,
      email: normaliseEmail(form.data.email),
      emergencyContact: emergencyContactFromForm(form.data),
      depositReceivedPaise: depositReceivedPaise ?? 0,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    return this.run(() => this.repository.updateTenant(parsed.data));
  }

  async checkoutTenant(
    pgId: string,
    tenantId: string,
    input: CheckoutTenantFormInput,
  ): Promise<CheckoutTenantResult> {
    const form = checkoutTenantFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const rentPaidFromDepositPaise = parseRupeesToPaise(form.data.rentPaidFromDepositRupees) ?? 0;
    const deductionPaise = parseRupeesToPaise(form.data.deductionRupees) ?? 0;
    const deductions =
      deductionPaise > 0
        ? [
            {
              label:
                form.data.deductionNote.trim() === ''
                  ? 'Deduction'
                  : form.data.deductionNote.trim(),
              amountPaise: deductionPaise,
              note: null,
            },
          ]
        : [];
    const reference = form.data.refundReference.trim();
    const parsed = checkoutTenantCallableSchema.safeParse({
      pgId,
      tenantId,
      checkoutDate: form.data.checkoutDate,
      rentPaidFromDepositPaise,
      deductions,
      refundMethod: form.data.refundMethod,
      refundReference: reference === '' ? null : reference,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    return this.run(() => this.repository.checkoutTenant(parsed.data));
  }

  async listBillsForMonth(pgId: string, billingMonth: string): Promise<RentBillDetails[]> {
    const month = billingMonthSchema.safeParse(billingMonth);
    if (!month.success) {
      throw validationError(zodFieldErrors(month.error));
    }
    return this.run(async () => {
      const bills = await this.repository.listBillsForMonth(pgId, month.data);
      return [...bills].sort(
        (left, right) =>
          compareRoomNumbers(left.roomNumber, right.roomNumber) ||
          left.tenantName.localeCompare(right.tenantName),
      );
    });
  }

  async listBillsForTenant(pgId: string, tenantId: string): Promise<RentBillDetails[]> {
    return this.run(async () => {
      const bills = await this.repository.listBillsForTenant(pgId, tenantId);
      return [...bills].sort((left, right) => right.billingMonth.localeCompare(left.billingMonth));
    });
  }

  async listOpenBills(pgId: string): Promise<RentBillDetails[]> {
    return this.run(async () => {
      const bills = await this.repository.listOpenBills(pgId);
      return [...bills].sort((left, right) => left.dueDate.localeCompare(right.dueDate));
    });
  }

  async ensureRentBills(pgId: string, billingMonth: string): Promise<EnsureRentBillsResult> {
    const parsed = ensureRentBillsCallableSchema.safeParse({ pgId, billingMonth });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    return this.run(() => this.repository.ensureRentBills(parsed.data));
  }

  async adjustRentBill(
    pgId: string,
    billId: string,
    input: AdjustRentBillFormInput,
  ): Promise<AdjustRentBillResult> {
    const form = adjustRentBillFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }
    const paise = parseRupeesToPaise(form.data.amountRupees);
    if (paise === null) {
      throw validationError({ amountRupees: 'Enter a valid amount.' });
    }
    const parsed = adjustRentBillCallableSchema.safeParse({
      pgId,
      billId,
      label: form.data.label,
      amountPaise: form.data.mode === 'discount' ? -paise : paise,
      reason: form.data.reason,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }
    return this.run(() => this.repository.adjustRentBill(parsed.data));
  }

  private async run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

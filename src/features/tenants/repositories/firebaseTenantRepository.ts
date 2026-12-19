import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';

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
import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type {
  AdjustRentBillCommand,
  CheckoutTenantCommand,
  CreateTenantCommand,
  EnsureRentBillsCommand,
  TenantRepository,
  UpdateTenantCommand,
} from './tenantRepository.interface';

function toPlain<T>(value: unknown): T {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString() as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toPlain<unknown>(item)) as T;
  }
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = toPlain<unknown>(entry);
    }
    return result as T;
  }
  return value as T;
}

function mapDocuments<T>(docs: { id: string; data(): DocumentData }[]): T[] {
  return docs.map((item) => ({ ...toPlain<T>(item.data()), id: item.id }));
}

export const firebaseTenantRepository: TenantRepository = {
  async listActiveTenants(pgId) {
    try {
      const snapshot = await getDocs(
        query(collection(getFirebaseDb(), 'pgs', pgId, 'tenants'), where('status', '==', 'active')),
      );
      return mapDocuments<TenantDetails>(snapshot.docs);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async getTenant(pgId, tenantId) {
    try {
      const snapshot = await getDoc(doc(getFirebaseDb(), 'pgs', pgId, 'tenants', tenantId));
      if (!snapshot.exists()) {
        throw new AppError(ERROR_CODES.TENANT_NOT_FOUND, 'This tenant no longer exists.');
      }
      return { ...toPlain<TenantDetails>(snapshot.data()), id: snapshot.id };
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createTenant(input: CreateTenantCommand): Promise<CreateTenantResult> {
    try {
      return await callFunction<CreateTenantCommand, CreateTenantResult>('createTenant', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updateTenant(input: UpdateTenantCommand): Promise<UpdateTenantResult> {
    try {
      return await callFunction<UpdateTenantCommand, UpdateTenantResult>('updateTenant', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async checkoutTenant(input: CheckoutTenantCommand): Promise<CheckoutTenantResult> {
    try {
      return await callFunction<CheckoutTenantCommand, CheckoutTenantResult>(
        'checkoutTenant',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listBillsForMonth(pgId, billingMonth) {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'pgs', pgId, 'rentBills'),
          where('billingMonth', '==', billingMonth),
        ),
      );
      return mapDocuments<RentBillDetails>(snapshot.docs);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listBillsForTenant(pgId, tenantId) {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'pgs', pgId, 'rentBills'),
          where('tenantId', '==', tenantId),
        ),
      );
      return mapDocuments<RentBillDetails>(snapshot.docs);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listOpenBills(pgId) {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'pgs', pgId, 'rentBills'),
          where('status', 'in', ['unpaid', 'partial']),
        ),
      );
      return mapDocuments<RentBillDetails>(snapshot.docs);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async ensureRentBills(input: EnsureRentBillsCommand): Promise<EnsureRentBillsResult> {
    try {
      return await callFunction<EnsureRentBillsCommand, EnsureRentBillsResult>(
        'ensureRentBills',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async adjustRentBill(input: AdjustRentBillCommand): Promise<AdjustRentBillResult> {
    try {
      return await callFunction<AdjustRentBillCommand, AdjustRentBillResult>(
        'adjustRentBill',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

import type { RefundMethod } from '@shared/constants/billing';
import type {
  AdjustRentBillResult,
  CheckoutDeduction,
  CheckoutTenantResult,
  CreateTenantResult,
  EnsureRentBillsResult,
  RentBillDetails,
  TenantDetails,
  UpdateTenantResult,
} from '@shared/types/billing';

export interface CreateTenantCommand {
  pgId: string;
  bedId: string;
  fullName: string;
  phone: string;
  email: string | null;
  emergencyContact: {
    name: string;
    phone: string;
    relation: string | null;
  } | null;
  joiningDate: string;
  depositReceivedPaise: number;
  idempotencyKey: string;
}

export interface UpdateTenantCommand {
  pgId: string;
  tenantId: string;
  fullName: string;
  phone: string;
  email: string | null;
  emergencyContact: {
    name: string;
    phone: string;
    relation: string | null;
  } | null;
  depositReceivedPaise: number;
}

export interface CheckoutTenantCommand {
  pgId: string;
  tenantId: string;
  checkoutDate: string;
  rentPaidFromDepositPaise: number;
  deductions: CheckoutDeduction[];
  refundMethod: RefundMethod | null;
  refundReference: string | null;
}

export interface EnsureRentBillsCommand {
  pgId: string;
  billingMonth: string;
}

export interface AdjustRentBillCommand {
  pgId: string;
  billId: string;
  label: string;
  amountPaise: number;
  reason: string;
}

export interface TenantRepository {
  listActiveTenants(pgId: string): Promise<TenantDetails[]>;
  getTenant(pgId: string, tenantId: string): Promise<TenantDetails>;
  createTenant(input: CreateTenantCommand): Promise<CreateTenantResult>;
  updateTenant(input: UpdateTenantCommand): Promise<UpdateTenantResult>;
  checkoutTenant(input: CheckoutTenantCommand): Promise<CheckoutTenantResult>;
  listBillsForMonth(pgId: string, billingMonth: string): Promise<RentBillDetails[]>;
  listBillsForTenant(pgId: string, tenantId: string): Promise<RentBillDetails[]>;
  listOpenBills(pgId: string): Promise<RentBillDetails[]>;
  ensureRentBills(input: EnsureRentBillsCommand): Promise<EnsureRentBillsResult>;
  adjustRentBill(input: AdjustRentBillCommand): Promise<AdjustRentBillResult>;
}

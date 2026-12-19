import type { BillStatus, PaymentMethod, RefundMethod, TenantStatus } from '../constants/billing';

export interface EmergencyContact {
  name: string;
  phone: string;
  relation: string | null;
}

export interface Assignment {
  floorId: string;
  floorNumber: number;
  roomId: string;
  roomNumber: string;
  bedId: string;
  bedLabel: string;
}

export interface LastPayment {
  paymentId: string;
  paidAt: string | null;
  amountPaise: number;
  method: PaymentMethod;
  billingMonth: string;
}

export interface TenantDetails {
  id: string;
  pgId: string;
  fullName: string;
  phone: string;
  email: string | null;
  emergencyContact: EmergencyContact | null;
  photoPath: string | null;
  joiningDate: string;
  depositReceivedPaise: number;
  status: TenantStatus;
  currentAssignment: Assignment | null;
  outstandingPaise: number;
  hasDues: boolean;
  lastPayment: LastPayment | null;
  checkedOutAt: string | null;
  lastCheckoutId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string;
}

export interface BillAdjustment {
  id: string;
  label: string;
  amountPaise: number;
  reason: string;
  createdAt: string | null;
  createdBy: string;
}

export interface RentBillDetails {
  id: string;
  pgId: string;
  tenantId: string;
  tenantName: string;
  floorId: string;
  floorNumber: number;
  roomId: string;
  roomNumber: string;
  bedId: string;
  bedLabel: string;
  billingMonth: string;
  dueDate: string;
  baseRentPaise: number;
  adjustments: BillAdjustment[];
  amountDuePaise: number;
  amountPaidPaise: number;
  balancePaise: number;
  status: BillStatus;
  lastPaymentAt: string | null;
  paidAt: string | null;
  reminderCount: number;
  lastReminderAt: string | null;
  lastReminderChannel: string | null;
  generatedBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PaymentDetails {
  id: string;
  pgId: string;
  tenantId: string;
  tenantName: string;
  billId: string;
  billingMonth: string;
  kind: 'payment' | 'reversal';
  amountPaise: number;
  method: PaymentMethod;
  paidAt: string | null;
  collectedMonth: string;
  referenceNo: string | null;
  notes: string | null;
  status: 'completed' | 'reversed';
  reversalOfPaymentId: string | null;
  reversedByPaymentId: string | null;
  receiptId: string | null;
  recordedBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ReceiptDetails {
  id: string;
  pgId: string;
  paymentId: string;
  kind: 'receipt' | 'credit_note';
  receiptNumber: string;
  tenantId: string;
  tenantName: string;
  billingMonth: string;
  amountPaise: number;
  status: 'pending' | 'generated' | 'failed' | 'void';
  storagePath: string | null;
  fileName: string | null;
  error: string | null;
  generatedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string;
}

export interface PaymentRecord {
  payment: PaymentDetails;
  receipt: ReceiptDetails | null;
}

export interface CheckoutDeduction {
  label: string;
  amountPaise: number;
  note: string | null;
}

export interface CheckoutDetails {
  id: string;
  pgId: string;
  tenantId: string;
  tenantName: string;
  assignment: Assignment;
  joiningDate: string;
  checkoutDate: string;
  depositHeldPaise: number;
  outstandingRentPaise: number;
  rentPaidFromDepositPaise: number;
  paymentIds: string[];
  deductions: CheckoutDeduction[];
  deductionsTotalPaise: number;
  refundablePaise: number;
  refundMethod: RefundMethod | null;
  refundReference: string | null;
  status: 'draft' | 'completed' | 'cancelled';
  completedAt: string | null;
  completedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string;
}

export interface CreateTenantResult {
  tenant: TenantDetails;
  bill: RentBillDetails;
}

export interface UpdateTenantResult {
  tenant: TenantDetails;
}

export interface CheckoutTenantResult {
  tenant: TenantDetails;
  checkout: CheckoutDetails;
}

export interface EnsureRentBillsResult {
  created: number;
  bills: RentBillDetails[];
}

export interface AdjustRentBillResult {
  bill: RentBillDetails;
}

export interface RecordPaymentResult {
  payment: PaymentDetails;
  receipt: ReceiptDetails;
  bill: RentBillDetails;
}

export interface DashboardSummary {
  month: string;
  totalFloors: number;
  totalRooms: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  activeTenants: number;
  openComplaints: number;
  billedPaise: number;
  paidPaise: number;
  duePaise: number;
  collectedPaise: number;
  occupancyPercent: number;
}

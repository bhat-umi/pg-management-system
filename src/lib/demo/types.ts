import type { UserProfile } from '@shared/types/auth';
import type {
  CheckoutDetails,
  PaymentDetails,
  ReceiptDetails,
  RentBillDetails,
  TenantDetails,
} from '@shared/types/billing';
import type { BedDetails, FloorDetails, PgDetails, RoomDetails } from '@shared/types/pg';

export interface DemoExpense {
  id: string;
  pgId: string;
  category: 'electricity' | 'water' | 'maintenance' | 'salary' | 'internet' | 'supplies' | 'other';
  amountPaise: number;
  expenseDate: string;
  billingMonth: string;
  vendor: string | null;
  description: string;
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank_transfer' | 'cheque' | 'other';
  referenceNo: string | null;
  receiptStoragePath: string | null;
  receiptFileName: string | null;
  status: 'active' | 'void';
  voidedAt: string | null;
  voidedBy: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoComplaint {
  id: string;
  pgId: string;
  tenantId: string | null;
  tenantName: string | null;
  floorId: string | null;
  floorNumber: number | null;
  roomId: string | null;
  roomNumber: string | null;
  category: 'plumbing' | 'electrical' | 'wifi' | 'housekeeping' | 'furniture' | 'other';
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  photoPaths: string[];
  resolutionNote: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoNotice {
  id: string;
  pgId: string;
  title: string;
  body: string;
  status: 'draft' | 'published' | 'archived';
  pinned: boolean;
  publishedAt: string | null;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoDb {
  version: 1;
  users: UserProfile[];
  pgs: PgDetails[];
  floors: FloorDetails[];
  rooms: RoomDetails[];
  beds: BedDetails[];
  tenants: TenantDetails[];
  bills: RentBillDetails[];
  payments: PaymentDetails[];
  receipts: ReceiptDetails[];
  checkouts: CheckoutDetails[];
  expenses: DemoExpense[];
  complaints: DemoComplaint[];
  notices: DemoNotice[];
  counters: Record<string, number>;
}

# PG Management System — Firestore Data Model

> Status: Step 1 design. No rules, indexes, functions, or SDK code have been created yet.
> This document is the source of truth for the schema. Read it with [ARCHITECTURE.md](./ARCHITECTURE.md).

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Money | Integer paise. No decimals. Negative values are allowed only in signed adjustment amounts and net profit. |
| Instants | Firestore `Timestamp`, written by Cloud Functions. Never a client clock. |
| Calendar dates | `YYYY-MM-DD` string. Date-only values never pass through a timezone conversion. |
| Billing month | `YYYY-MM` string. |
| Timezone | Each PG stores an IANA timezone, default `Asia/Kolkata`. Functions use it for "today", month rollover, and payment collection month. |
| Document IDs | Auto IDs unless a deterministic ID is shown. Deterministic IDs make retries idempotent. |
| Missing values | Use `null` for an optional field that must exist in the document shape. Do not store `undefined`. |
| Timestamps on write | `createdAt`, `updatedAt`, and similar fields always use the server timestamp. Clients cannot set them. |
| Audit fields | Sensitive writes record `createdBy` or `updatedBy` as a UID or `"system"`. Actor role is checked on the server. |
| Writes | Direct client writes are denied for all collections. Cloud Functions with the Admin SDK are the only writers. |
| Deletion | Financial and tenant records are never hard-deleted. Rooms and beds are hard-deleted only when vacant. Tenants use `checked_out` status. Users are deleted only under the rule in ARCHITECTURE.md. |
| Collection scope | PG-owned collections are subcollections of `pgs/{pgId}`. A rule or query therefore scopes them by `pgId` directly. |
| PII | Phone, email, ID documents, and photos are personal data. They appear only where needed, are never placed in logs or audit summaries, and are readable only by the owning owner. |

### Common aliases used below

```text
Timestamp        = Firestore Timestamp
MoneyPaise        = integer, normally >= 0
BillingMonth      = "YYYY-MM"
DateOnly          = "YYYY-MM-DD"
FloorNumber       = integer >= 0; 0 displays as "Ground Floor", 1 as "Floor 1", ...
RoomType          = 1 | 2 | 3 | 4            // sharing count and bed capacity
PaymentMethod     = "cash" | "upi" | "card" | "bank_transfer" | "cheque" | "other" | "deposit_adjustment"
ReminderChannel   = "whatsapp" | "sms" | "email" | "manual_link"
```

## 2. Collection map

```mermaid
erDiagram
  USERS ||--o{ PGS : owns
  PGS ||--o{ FLOORS : has
  PGS ||--o{ ROOMS : has
  PGS ||--o{ BEDS : has
  PGS ||--o{ TENANTS : has
  PGS ||--o{ RENT_BILLS : has
  PGS ||--o{ PAYMENTS : has
  PGS ||--o{ RECEIPTS : has
  PGS ||--o{ CHECKOUTS : has
  PGS ||--o{ DOCUMENTS : has
  PGS ||--o{ EXPENSES : has
  PGS ||--o{ COMPLAINTS : has
  PGS ||--o{ NOTICES : has
  PGS ||--o{ REMINDERS : has
  PGS ||--o{ MONTHLY_STATS : has
  PGS ||--o{ COUNTERS : has
  PGS ||--o{ UNIQUE_KEYS : has
  FLOORS ||--o{ ROOMS : contains
  ROOMS ||--o{ BEDS : contains
  ROOMS ||--o{ TENANTS : "currently houses"
  BEDS ||--o| TENANTS : "occupied by"
  TENANTS ||--o{ RENT_BILLS : billed
  TENANTS ||--o{ PAYMENTS : pays
  TENANTS ||--o{ DOCUMENTS : uploads
  TENANTS ||--o{ CHECKOUTS : settles
  RENT_BILLS ||--o{ PAYMENTS : receives
  RENT_BILLS ||--o{ REMINDERS : reminds
  PAYMENTS ||--o| RECEIPTS : documents
  USERS ||--o{ AUDIT_LOGS : performs
  USERS ||--o{ IDEMPOTENCY_KEYS : claims
```

Root collections: `users`, `pgs`, `auditLogs`, `idempotencyKeys`.

Subcollections under `pgs/{pgId}`: `floors`, `rooms`, `beds`, `tenants`, `rentBills`, `payments`, `receipts`, `checkouts`, `documents`, `expenses`, `complaints`, `notices`, `reminders`, `monthlyStats`, `counters`, `uniqueKeys`.

## 3. Shared value objects

These small maps are embedded in documents. They are not separate collections.

```text
Address {
  line1: string
  line2: string | null
  city: string
  state: string
  pincode: string
  country: string                  // default "India"
}

PgSettings {
  timezone: string                 // IANA name, default "Asia/Kolkata"
  currency: "INR"
  rentDueDay: integer              // 1..28, due date in each billing month
  remindersEnabled: boolean
  reminderDaysBefore: integer[]    // sorted unique offsets, for example [3, 1, 0]
}

PgCounts {
  totalFloors: integer
  totalRooms: integer
  totalBeds: integer
  occupiedBeds: integer
  vacantBeds: integer
  activeTenants: integer
  tenantsWithDues: integer
  outstandingRentPaise: MoneyPaise
  openComplaints: integer
}

Assignment {
  floorId: string
  floorNumber: FloorNumber
  roomId: string
  roomNumber: string
  bedId: string
  bedLabel: string                 // "Bed 1"
}

EmergencyContact {
  name: string
  phone: string
  relation: string | null
}

LastPayment {
  paymentId: string
  paidAt: Timestamp
  amountPaise: MoneyPaise
  method: PaymentMethod
  billingMonth: BillingMonth
}

BillAdjustment {
  id: string                       // UUID generated by the service
  label: string
  amountPaise: integer             // signed: negative is a discount, positive is an extra charge
  reason: string
  createdAt: Timestamp
  createdBy: string                // uid
}

Deduction {
  label: string
  amountPaise: MoneyPaise
  note: string | null
}
```

## 4. Root collections

### 4.1 `users/{uid}`

One document per authenticated account. The document ID is the Firebase Auth UID. It stores profile and access state. The role is also present in a custom claim.

| Field | Type | Notes |
| --- | --- | --- |
| `uid` | `string` | Same as document ID. |
| `email` | `string` | Lowercased. Matches the Auth email. |
| `displayName` | `string` | Owner's name or admin's name. |
| `phone` | `string \| null` | Stored in E.164 form when present. |
| `role` | `"super_admin" \| "pg_owner"` | Must match the custom claim. Set only by a function or bootstrap script. |
| `status` | `"active" \| "disabled"` | Rules require `active`. Disable also sets Auth `disabled` and revokes tokens. |
| `mustChangePassword` | `boolean` | `true` while an owner still uses the temporary password. Rules block all business reads and writes while true. Always `false` for admins. |
| `pgIds` | `string[]` | Owned PG IDs. Empty for admins. Used by rules and the PG switcher. Kept in sync when a PG is created. |
| `lastLoginAt` | `Timestamp \| null` | Set by sign-in flow or Auth trigger. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last profile change. |
| `createdBy` | `string \| null` | Admin UID, or `null` for the bootstrap script. |
| `disabledAt` | `Timestamp \| null` | Set on disable; cleared on enable. |

Invariants:

- Role changes between `pg_owner` and `super_admin` are not supported from the UI. A role change would require a manual operator action plus token revocation.
- `pgIds` mirrors the PG documents where `ownerId == uid`. Changing one side without the other is a bug.
- A user document is created only by the bootstrap script or `adminCreateOwner`. The owner never writes this document.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `users` | `role ASC, createdAt DESC` | Admin owner list, newest first. |

### 4.2 `pgs/{pgId}`

One document per PG. This is the tenant-isolation boundary for rules and data access.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Same as document ID. |
| `name` | `string` | PG display name. |
| `address` | `Address` | Full postal address. |
| `contactNumber` | `string` | PG contact phone. |
| `ownerId` | `string` | UID of the owning PG Owner. Immutable after creation. |
| `ownerName` | `string` | Denormalized from `users.displayName` for admin lists. |
| `ownerEmail` | `string` | Denormalized from `users.email` for admin lists. |
| `status` | `"active" \| "archived"` | Only active PGs are selectable. Archive is available through a later admin/operator flow, not owner delete. |
| `floorCount` | `integer` | Source of truth for the number of floors, for example `2` means floors 0 and 1. |
| `settings` | `PgSettings` | Timezone, due day, reminder window. |
| `counts` | `PgCounts` | Denormalized dashboard counters. See section 8. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |
| `createdBy` | `string` | UID of the owner who created the PG. |

Invariants:

- `ownerId` never changes. Moving a PG between owners is not in scope.
- Creating a PG adds its ID to `users/{ownerId}.pgIds` in the same transaction.
- Floors are created as `f0` through `f{floorCount - 1}`. Increasing `floorCount` adds floor documents. Decreasing it is allowed only when every removed floor has no rooms.
- `counts.vacantBeds = counts.totalBeds - counts.occupiedBeds` always.
- `counts.activeTenants = counts.occupiedBeds` in this design because every active tenant occupies exactly one bed.
- `counts.totalFloors = floorCount`.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `pgs` | `ownerId ASC, createdAt DESC` | Admin PG list for one owner; owner PG picker if it queries instead of using `pgIds`. |

### 4.3 `pgs/{pgId}/floors/{floorId}`

One document per floor. Document ID is `f{floorNumber}`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `f0`, `f1`, and so on. |
| `pgId` | `string` | Parent PG ID. |
| `floorNumber` | `FloorNumber` | 0-based and immutable. |
| `label` | `string` | `"Ground Floor"` for 0, otherwise `"Floor N"`. |
| `roomCount` | `integer` | Denormalized count of rooms on this floor. |
| `bedCount` | `integer` | Denormalized number of beds on this floor. |
| `occupiedBeds` | `integer` | Denormalized occupied beds. |
| `vacantBeds` | `integer` | Denormalized vacant beds. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

Invariants: `vacantBeds = bedCount - occupiedBeds`; `roomCount` counts all rooms on the floor.

Indexes: none beyond automatic single-field indexes. The floor list is ordered by `floorNumber`.

### 4.4 `pgs/{pgId}/rooms/{roomId}`

One document per room. The room belongs to exactly one floor.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `floorId` | `string` | `f{floorNumber}`. |
| `floorNumber` | `FloorNumber` | Denormalized for room searches and lists. |
| `roomNumber` | `string` | Display value, for example `"101"` or `"A-2"`. |
| `roomNumberNormalized` | `string` | Trimmed, collapsed, lowercased value. Unique within the PG through `uniqueKeys`. |
| `roomType` | `RoomType` | Sharing count. Also the bed capacity: 1, 2, 3, or 4. |
| `rentPerBedPaise` | `MoneyPaise` | Monthly rent for one bed. Must be greater than zero. |
| `bedCount` | `integer` | Always equals `roomType` while the room exists. |
| `occupiedBeds` | `integer` | Denormalized count of occupied beds in this room. |
| `vacantBeds` | `integer` | Denormalized count of vacant beds in this room. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |
| `createdBy` | `string` | Owner UID. |

Bed generation and room changes:

- Creating a room creates beds `b1` through `b{roomType}` in the same transaction. Bed ID is `{roomId}_b{position}`.
- Increasing `roomType` adds the missing beds. Decreasing it requires every removed bed to be vacant, then deletes those beds.
- Room number uniqueness covers the whole PG, not one floor. `uniqueKeys` enforces it inside the transaction so two concurrent creates cannot both succeed.
- Changing `rentPerBedPaise` affects bills generated after the change. Already generated bills keep their snapshot until the owner adjusts them through `adjustRentBill`.
- A room can be deleted only when `occupiedBeds = 0`. Deleting it removes its vacant beds and its uniqueness key.
- A room cannot be moved to another floor. Delete and recreate it while vacant if needed.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `rooms` | `floorId ASC, roomNumber ASC` | Room list for a floor. |

### 4.5 `pgs/{pgId}/beds/{bedId}`

One document per bed. Bed ID is `{roomId}_b{position}`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `{roomId}_b{position}`. |
| `pgId` | `string` | Parent PG ID. |
| `floorId` | `string` | Denormalized for floor queries and display. |
| `floorNumber` | `FloorNumber` | Denormalized. |
| `roomId` | `string` | Parent room ID. |
| `roomNumber` | `string` | Denormalized current room number. |
| `position` | `integer` | 1-based position in the room. |
| `label` | `string` | `"Bed 1"`, `"Bed 2"`, and so on. |
| `status` | `"vacant" \| "occupied"` | Denormalized occupancy. |
| `currentTenantId` | `string \| null` | Tenant occupying the bed, or `null`. |
| `currentTenantName` | `string \| null` | Snapshot for fast bed map display; updated when the active tenant is renamed. |
| `occupiedAt` | `Timestamp \| null` | When the current tenant took the bed. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

Invariants:

- A bed is occupied if and only if `currentTenantId` is not null.
- One tenant can be the current tenant of at most one bed. Assign and move transaction checks enforce this.
- The tenant's `currentAssignment.bedId` and the bed's `currentTenantId` are written in the same transaction.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `beds` | `roomId ASC, position ASC` | Bed list for a room. Vacant beds are derived from the returned statuses for rooms with at most four beds. |

## 5. Tenant lifecycle and billing collections

### 5.1 `pgs/{pgId}/tenants/{tenantId}`

One document per tenant stay. A tenant who checks out and later rejoins gets a new tenant document. Active tenants always have a current assignment; the system has no unassigned active state.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `fullName` | `string` | Display name. |
| `phone` | `string` | Phone number. Used for contact and reminders. |
| `email` | `string \| null` | Optional email. Used for email reminders when present. |
| `emergencyContact` | `EmergencyContact \| null` | Optional emergency contact. |
| `photoPath` | `string \| null` | Storage path of the profile photo, never a download URL. |
| `joiningDate` | `DateOnly` | Date the tenant joined. |
| `depositReceivedPaise` | `MoneyPaise` | Deposit held at joining. History value; checkout records the settlement. |
| `status` | `"active" \| "checked_out"` | Only active tenants appear in active lists and filters. |
| `currentAssignment` | `Assignment \| null` | Current floor, room, and bed. `null` after checkout. |
| `outstandingPaise` | `MoneyPaise` | Sum of `balancePaise` over this tenant's unpaid or partial bills. Denormalized. |
| `hasDues` | `boolean` | Always `outstandingPaise > 0`. Denormalized for equality filters. |
| `lastPayment` | `LastPayment \| null` | Latest completed non-reversal rent payment that is not a deposit adjustment. Denormalized for lists. |
| `checkedOutAt` | `Timestamp \| null` | When checkout completed. |
| `lastCheckoutId` | `string \| null` | Most recent completed checkout document. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |
| `createdBy` | `string` | Owner UID who created the tenant. |

Validation and lifecycle:

- Active tenants must have a non-null `currentAssignment`. Checked-out tenants must have `currentAssignment = null` and a non-null `checkedOutAt`.
- Search and filters use this document only. The tenant repository fetches active tenants with indexed equality filters, then applies name and phone text search in memory. Phone search compares digits only.
- Active tenant counts are small for one PG. The soft target is 1,000 active tenants per PG. If a PG exceeds that, add prefix `searchTokens` and a dedicated index instead of changing the UI layer.
- Renaming a tenant updates `fullName` here, the active bed's `currentTenantName`, open complaint name snapshots, and open or partial bill name snapshots in the same transaction. Paid bills, receipts, and completed checkouts keep their historical name.
- A tenant is never hard-deleted. Cancelling a newly created tenant is a checkout with zero deposit if no payments exist; otherwise the owner uses the normal settlement.
- `depositReceivedPaise` is not reduced when a refund is paid. The refund and deductions live in `checkouts`.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `tenants` | `status ASC, currentAssignment.floorId ASC, currentAssignment.roomId ASC` | Active tenant list with optional floor and room filters. Covers `status`, `status + floorId`, and `status + floorId + roomId` through the index prefix. The room filter always sends its floor ID. |
| `tenants` | `status ASC, hasDues ASC, currentAssignment.floorId ASC, currentAssignment.roomId ASC` | Paid/unpaid filter combined with status and optional floor and room filters. |

The repository performs text search and final sorting by name in memory. Do not add `orderBy` on name to these queries, because that would need a separate index for every combination. Checked-out tenants are few; the repository loads them with `status == checked_out` and no extra composite index.

### 5.2 `pgs/{pgId}/rentBills/{billId}`

One bill per tenant per billing month. Document ID is `{tenantId}_{billingMonth}`, for example `T8f2c_2026-12`. The deterministic ID prevents duplicate bills when the daily job runs again.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `{tenantId}_{billingMonth}`. |
| `pgId` | `string` | Parent PG ID. |
| `tenantId` | `string` | Billed tenant. |
| `tenantName` | `string` | Snapshot. Updated only while the bill is unpaid or partial. |
| `floorId` | `string` | Snapshot of the tenant's floor when the bill was generated. |
| `floorNumber` | `FloorNumber` | Snapshot. |
| `roomId` | `string` | Snapshot of the room when the bill was generated. |
| `roomNumber` | `string` | Snapshot. Updated on room rename only while unpaid or partial. |
| `bedId` | `string` | Snapshot. |
| `bedLabel` | `string` | Snapshot. |
| `billingMonth` | `BillingMonth` | Month the rent belongs to. Immutable. |
| `dueDate` | `DateOnly` | Due date in the billing month, from `settings.rentDueDay`. |
| `baseRentPaise` | `MoneyPaise` | Room rent per bed at the time the bill was created. Later adjustments go in `adjustments`. |
| `adjustments` | `BillAdjustment[]` | Signed extra charges, discounts, or partial-month proration. |
| `amountDuePaise` | `MoneyPaise` | `baseRentPaise + sum(adjustments.amountPaise)`. Never negative. |
| `amountPaidPaise` | `MoneyPaise` | Sum of completed payment amounts applied to this bill minus reversed amounts. Never greater than `amountDuePaise`. |
| `balancePaise` | `MoneyPaise` | `amountDuePaise - amountPaidPaise`. |
| `status` | `"unpaid" \| "partial" \| "paid" \| "waived" \| "void"` | Derived from the amounts. See the rules below. |
| `lastPaymentAt` | `Timestamp \| null` | Most recent payment or reversal that touched this bill. |
| `paidAt` | `Timestamp \| null` | When the bill first reached a zero balance through payments. |
| `reminderCount` | `integer` | Number of logged reminders that were sent or shared. |
| `lastReminderAt` | `Timestamp \| null` | Time of the latest sent or shared reminder. |
| `lastReminderChannel` | `ReminderChannel \| null` | Channel of the latest reminder. |
| `generatedBy` | `string` | Owner UID, or `"system"` for the scheduled job. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

Status rules:

| Condition | Status |
| --- | --- |
| Bill was cancelled before any payment | `void` |
| `amountDuePaise = 0` through a full adjustment, with no payment | `waived` |
| `amountDuePaise > 0`, `balancePaise = amountDuePaise` | `unpaid` |
| `0 < amountPaidPaise < amountDuePaise` | `partial` |
| `balancePaise = 0` and `amountPaidPaise > 0` | `paid` |

Business rules enforced by functions:

- A payment is applied to exactly one bill. Its amount must be greater than zero and must not exceed `balancePaise`. Overpayment is rejected in the first release; there is no advance credit balance.
- The daily bill job and the `assignTenantToBed` callable create the current month's bill for active tenants if it is missing. `recordPayment` also creates a missing bill for the requested month before applying the payment. This covers advance and backfill payments.
- `voidRentBill` is allowed only when `amountPaidPaise = 0`. A void bill has no balance and is excluded from dues and billed totals. It keeps the document for history.
- Adjusting a bill changes `amountDuePaise`, `balancePaise`, the bill status, tenant dues, PG counters, and monthly stats in one transaction. A bill with payments cannot be adjusted below the amount already paid.
- A room move does not rewrite an already generated bill. The bill keeps the old room and rent snapshot. The owner can adjust the bill if a rent change is agreed for that month.
- Reversal of a payment is handled by the rules in section 5.3. It reopens the bill balance.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `rentBills` | `tenantId ASC, billingMonth DESC` | Bill history for one tenant. Direct document reads use the deterministic ID. |
| `rentBills` | `billingMonth ASC, status ASC, balancePaise DESC` | "Who has not paid" and dues list for a month, with `status in [unpaid, partial]`. |
| `rentBills` | `status ASC, dueDate ASC` | Reminder scheduler. |
| `rentBills` (collection group) | `status ASC, dueDate ASC` | Reminder scheduler across all PGs. Admin SDK only; clients cannot run this collection-group query. |

### 5.3 `pgs/{pgId}/payments/{paymentId}`

An append-only record of money applied to a bill. Payments are never edited or deleted. A mistake is corrected with a reversal record.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `tenantId` | `string` | Tenant who paid. |
| `tenantName` | `string` | Snapshot at payment time. |
| `billId` | `string` | Bill this entry applies to. |
| `billingMonth` | `BillingMonth` | Rent month of the bill. |
| `kind` | `"payment" \| "reversal"` | A reversal removes a previous payment. |
| `amountPaise` | `MoneyPaise` | Always greater than zero. For a reversal it is the amount removed. |
| `method` | `PaymentMethod` | `deposit_adjustment` is used only when a checkout settles rent from the deposit. For a reversal, the original method. |
| `paidAt` | `Timestamp` | When the money was received. For a reversal, when it was reversed. |
| `collectedMonth` | `BillingMonth` | `paidAt` converted to the PG timezone. Used for collection queries and monthly stats. Immutable. |
| `referenceNo` | `string \| null` | UPI transaction ID, cheque number, receipt reference, and so on. |
| `notes` | `string \| null` | Free text from the owner. |
| `status` | `"completed" \| "reversed"` | A reversal entry is always completed. The original payment becomes `reversed`. |
| `reversalOfPaymentId` | `string \| null` | Set on a reversal entry; points to the original payment. |
| `reversedByPaymentId` | `string \| null` | Set on an original payment after it is reversed. |
| `receiptId` | `string \| null` | Receipt document ID. Equal to the payment ID when created. |
| `recordedBy` | `string` | UID of the owner who recorded the entry. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change, for example when a reversal is linked. |

Reversal rules:

- Only a completed original payment can be reversed once. A reversal against a deposit adjustment first reverses the rent payments created by the checkout; checkout reversal is not exposed in the first release, so the function blocks it on a completed checkout.
- The original payment gets `status = reversed` and `reversedByPaymentId`. The new reversal entry has `kind = reversal`, `reversalOfPaymentId`, the same bill and amount, and `collectedMonth` set to the reversal month.
- Both the bill and the tenant dues are updated in one transaction with the reversal entry. The reversal reduces the collection month's totals, not the original collection month's totals. This follows cash accounting.
- The original receipt is marked void only as a record flag. Its stored PDF is not silently replaced. The reversal gets a credit note receipt.
- The tenant's `lastPayment` is recomputed from the latest remaining non-reversed, non-deposit-adjustment payment.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `payments` | `tenantId ASC, paidAt DESC` | Payment history for a tenant. Kind and status are filtered in the repository for the small per-tenant result. |
| `payments` | `collectedMonth ASC, paidAt DESC` | Payments collected in a month, reports, and export. |

### 5.4 `pgs/{pgId}/receipts/{receiptId}`

A generated rent receipt or credit note. The document ID equals the payment ID, so each payment entry maps to one receipt document.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Same as `paymentId`. |
| `pgId` | `string` | Parent PG ID. |
| `paymentId` | `string` | Source payment entry. |
| `kind` | `"receipt" \| "credit_note"` | `receipt` for a payment, `credit_note` for a reversal. |
| `receiptNumber` | `string` | `R-YYYYMM-000001` for a receipt, `CN-YYYYMM-000001` for a credit note. Unique within the PG. |
| `tenantId` | `string` | Tenant. |
| `tenantName` | `string` | Snapshot printed on the PDF. |
| `billingMonth` | `BillingMonth` | Rent month printed on the document. |
| `amountPaise` | `MoneyPaise` | Printed amount. |
| `status` | `"pending" \| "generated" \| "failed" \| "void"` | Payment transaction creates `pending`. The PDF worker updates it. `void` is used on the receipt of a reversed payment. |
| `storagePath` | `string \| null` | `pgs/{pgId}/receipts/{receiptId}.pdf` after generation. |
| `fileName` | `string \| null` | Download name, for example `R-202612-000001.pdf`. |
| `error` | `string \| null` | Safe failure reason for retries. No stack trace. |
| `generatedAt` | `Timestamp \| null` | When PDF generation succeeded. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |
| `createdBy` | `string` | Owner UID or `"system"`. |

Receipt numbers come from `counters` in the same transaction as the payment. `receiptId = paymentId` means no separate index is needed. Reads use a direct document lookup or the payment history.

### 5.5 `pgs/{pgId}/checkouts/{checkoutId}`

A checkout and deposit settlement record. A draft records an in-progress wizard. A completed record is immutable.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `tenantId` | `string` | Tenant being checked out. |
| `tenantName` | `string` | Snapshot. |
| `assignment` | `Assignment` | Floor, room, and bed snapshot at checkout. |
| `joiningDate` | `DateOnly` | Snapshot from the tenant. |
| `checkoutDate` | `DateOnly` | Date the tenant leaves. |
| `depositHeldPaise` | `MoneyPaise` | Deposit held at settlement. Normally the tenant's `depositReceivedPaise`. |
| `outstandingRentPaise` | `MoneyPaise` | Total unpaid rent when settlement was computed. |
| `rentPaidFromDepositPaise` | `MoneyPaise` | Part of the deposit used to settle unpaid bills. Creates one or more `deposit_adjustment` payments. Zero or more, and never more than `depositHeldPaise` or the outstanding rent. |
| `paymentIds` | `string[]` | Payment entries created from the deposit adjustment. |
| `deductions` | `Deduction[]` | Damage or other non-rent deductions from the refundable deposit. |
| `deductionsTotalPaise` | `MoneyPaise` | Sum of deductions. |
| `refundablePaise` | `MoneyPaise` | `depositHeldPaise - rentPaidFromDepositPaise - deductionsTotalPaise`. Never negative. |
| `refundMethod` | `"cash" \| "upi" \| "bank_transfer" \| "cheque" \| "other" \| null` | How the refund is paid. Required before completion when refundable amount is above zero. |
| `refundReference` | `string \| null` | Transaction or cheque reference for the refund. |
| `status` | `"draft" \| "completed" \| "cancelled"` | Only a draft can be edited or cancelled. |
| `completedAt` | `Timestamp \| null` | Completion time. |
| `completedBy` | `string \| null` | Owner UID who completed it. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |
| `createdBy` | `string` | Owner UID who started the checkout. |

Completion transaction, in outline:

1. Validate the draft and recalculate outstanding rent from bills.
2. Create deposit-adjustment payments for open bills, up to `rentPaidFromDepositPaise`. These update bills, tenant dues, monthly stats, and receipts like other payments, but they do not add cash to `rentCollectedPaise`; they add to `rentSettledFromDepositPaise`.
3. Set the checkout to `completed` and write the refund details. A refund is a deposit liability payment, not a rent payment, so it does not change rent collected.
4. Set the tenant to `checked_out`, clear the assignment, and set `checkedOutAt` and `lastCheckoutId`.
5. Set the bed to vacant, decrement occupied counts, and decrement active tenants and vacant/occupied counters in room, floor, and PG. Open complaints do not block checkout, but the UI warns about them.
6. Cancel other drafts for the same tenant.

If dues are more than available deposit, the owner chooses how much of the deposit to apply. Any remaining dues stay on the checked-out tenant and remain visible in dues queries until paid or voided. A refundable amount can never be negative.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `checkouts` | `tenantId ASC, createdAt DESC` | Checkout history for a tenant. |
| `checkouts` | `status ASC, completedAt DESC` | Completed checkout list and reports. |

## 6. Supporting PG collections

### 6.1 `pgs/{pgId}/documents/{documentId}`

Metadata for a tenant's uploaded document. The document ID is generated by the client for the upload path, then verified by a callable before this record is created.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Client-generated UUID. Also part of the Storage path. |
| `pgId` | `string` | Parent PG ID. |
| `tenantId` | `string` | Owning tenant. |
| `type` | `"aadhaar" \| "id_proof" \| "agreement" \| "other"` | Document category. |
| `title` | `string` | Owner-entered label, for example `"Aadhaar front"`. |
| `fileName` | `string` | Sanitized original file name. |
| `storagePath` | `string` | `pgs/{pgId}/tenants/{tenantId}/documents/{documentId}/{fileName}`. |
| `contentType` | `string` | Allowed: `application/pdf`, `image/jpeg`, `image/png`. |
| `sizeBytes` | `integer` | Actual object size reported by Storage. Maximum 10 MB. |
| `status` | `"active" \| "deleted"` | Soft-deleted records remain for audit. |
| `uploadedAt` | `Timestamp` | When `finalizeTenantDocument` accepted the upload. |
| `uploadedBy` | `string` | Owner UID. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |
| `deletedAt` | `Timestamp \| null` | When soft-deleted. |
| `deletedBy` | `string \| null` | Owner UID who deleted it. |

Upload and access flow:

1. The client generates a UUID and uploads directly to the Storage path. Storage Rules validate membership, file type, and size.
2. `finalizeTenantDocument` checks the stored object's metadata, then creates this document with `status = active`. A failed finalize leaves an unreferenced object that the cleanup job removes.
3. Preview and download call `getTenantFileUrl`, which checks the owner and tenant, then returns a signed URL valid for five minutes. Signed URLs are never stored in Firestore.
4. Delete is a callable. It sets `status = deleted`, records who and when, and removes the Storage object. A deleted record cannot get a new signed URL.

Tenant profile photos use the fixed Storage path `pgs/{pgId}/tenants/{tenantId}/photo/{fileName}` and are referenced only by `tenants.photoPath`. The upload and signed-URL flow is the same. Replacing a photo removes the old object after the tenant document points to the new object.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `documents` | `tenantId ASC, status ASC, uploadedAt DESC` | Active documents for a tenant, newest first. |

### 6.2 `pgs/{pgId}/expenses/{expenseId}`

An operating expense. Expenses affect the monthly profit summary but not tenant dues.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `category` | `"electricity" \| "water" \| "maintenance" \| "salary" \| "internet" \| "supplies" \| "other"` | Expense category. |
| `amountPaise` | `MoneyPaise` | Must be greater than zero. |
| `expenseDate` | `DateOnly` | Date the expense belongs to. |
| `billingMonth` | `BillingMonth` | Derived from `expenseDate`, for example `2026-12`. Changed only if the date moves to another month. |
| `vendor` | `string \| null` | Payee or vendor name. |
| `description` | `string` | What the expense was for. |
| `paymentMethod` | `"cash" \| "upi" \| "card" \| "bank_transfer" \| "cheque" \| "other"` | How it was paid. Deposit adjustment is not valid for expenses. |
| `referenceNo` | `string \| null` | Optional bill or transaction reference. |
| `receiptStoragePath` | `string \| null` | Storage path `pgs/{pgId}/expenses/{expenseId}/{file}` after `finalizeExpenseReceipt`. |
| `receiptFileName` | `string \| null` | Display name of the uploaded receipt file. |
| `status` | `"active" \| "void"` | A void expense stays for history and is excluded from totals. |
| `voidedAt` | `Timestamp \| null` | When voided. |
| `voidedBy` | `string \| null` | Owner UID who voided it. |
| `createdBy` | `string` | Owner UID. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

Create, update, void, and their monthly totals update the affected `monthlyStats` documents in the same transaction. Moving an expense to another month updates both months. `voidExpense` is used instead of delete, so old profit reports do not change silently.

Expense receipts are PDF, JPG, PNG, or WebP files of 5 MB or less. The browser uploads to a new path under `pgs/{pgId}/expenses/{expenseId}/`, then `finalizeExpenseReceipt` checks the stored object and updates the expense. `getExpenseReceiptUrl` returns a signed read URL that expires after five minutes. Signed URLs are never stored in Firestore.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `expenses` | `billingMonth ASC, expenseDate DESC` | Expense list for a month. The repository filters active or void in memory unless a status filter is explicitly needed. |

### 6.3 `pgs/{pgId}/complaints/{complaintId}`

A tenant or common-area complaint and maintenance request. Only PG Owners use this collection in the first release; tenant self-service is not in scope.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `tenantId` | `string \| null` | Tenant who raised it, or `null` for a common-area issue. |
| `tenantName` | `string \| null` | Snapshot for display. |
| `floorId` | `string \| null` | Affected floor, when known. |
| `floorNumber` | `FloorNumber \| null` | Snapshot. |
| `roomId` | `string \| null` | Affected room, when known. |
| `roomNumber` | `string \| null` | Snapshot. |
| `category` | `"plumbing" \| "electrical" \| "wifi" \| "housekeeping" \| "furniture" \| "other"` | Complaint type. |
| `title` | `string` | Short summary. |
| `description` | `string` | Full details. |
| `priority` | `"low" \| "medium" \| "high"` | Triage priority. |
| `status` | `"open" \| "in_progress" \| "resolved" \| "closed"` | Workflow state. |
| `photoPaths` | `string[]` | Storage paths under `pgs/{pgId}/complaints/{complaintId}/...`. Maximum three. No URLs stored. |
| `resolutionNote` | `string \| null` | Filled when resolved or closed. |
| `resolvedAt` | `Timestamp \| null` | When marked resolved. |
| `resolvedBy` | `string \| null` | Owner UID. |
| `createdBy` | `string` | Owner UID who logged it. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

`counts.openComplaints` on the PG counts complaints with status `open` or `in_progress`. Creating a complaint and changing its status between open and closed states update the PG counter in the same transaction. Complaints are not deleted. Closed complaints are never edited except for internal notes that do not change the resolution snapshot.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `complaints` | `status ASC, createdAt DESC` | Complaint list filtered by one status or an `in` list of open statuses. |
| `complaints` | `tenantId ASC, createdAt DESC` | Complaints for one tenant. |

### 6.4 `pgs/{pgId}/notices/{noticeId}`

A notice or announcement for the PG. The model keeps publish state and expiry so a future tenant view can reuse it without schema changes.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `pgId` | `string` | Parent PG ID. |
| `title` | `string` | Notice title. |
| `body` | `string` | Notice text. Plain text in the first release. |
| `status` | `"draft" \| "published" \| "archived"` | Only published notices are visible to non-owner views. |
| `pinned` | `boolean` | Pinned notices sort first in the owner UI. |
| `publishedAt` | `Timestamp \| null` | Set on first publish. |
| `expiresAt` | `Timestamp \| null` | Optional expiry. Expired notices remain stored. |
| `createdBy` | `string` | Owner UID. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `notices` | `status ASC, publishedAt DESC` | Published notices, newest first. Pinned sorting is done in memory on the small list. |

### 6.5 `pgs/{pgId}/reminders/{reminderId}`

A log of one reminder attempt for one bill. Document ID is `{billId}_{YYYY-MM-DD}_{channel}`, where the date is the PG-local send date. The ID prevents duplicate sends by a retried scheduler run.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `{billId}_{YYYY-MM-DD}_{channel}`. |
| `pgId` | `string` | Parent PG ID. |
| `billId` | `string` | Related bill. |
| `tenantId` | `string` | Billed tenant. |
| `tenantName` | `string` | Snapshot for the reminder view. |
| `billingMonth` | `BillingMonth` | Bill month. |
| `channel` | `ReminderChannel` | `manual_link` records a WhatsApp or share-link reminder the owner sent from the UI. |
| `recipient` | `string` | Phone number or email used. Kept for delivery audit. |
| `status` | `"queued" \| "sent" \| "failed"` | Provider or manual share result. |
| `providerMessageId` | `string \| null` | External provider reference when one exists. |
| `error` | `string \| null` | Safe failure message for retry. |
| `sentAt` | `Timestamp \| null` | Set when sent or logged as shared. |
| `createdBy` | `string` | Owner UID for manual share, or `"system"`. |
| `createdAt` | `Timestamp` | Creation time. |
| `updatedAt` | `Timestamp` | Last change. |

Only a sent reminder increments the bill's reminder fields. A failed reminder can be retried by updating the same document. Provider credentials, templates, and channel selection are deployment configuration, not Firestore data.

Indexes:

| Collection | Fields | Used by |
| --- | --- | --- |
| `reminders` | `billId ASC, createdAt DESC` | Reminder history for a bill. |

### 6.6 `pgs/{pgId}/monthlyStats/{month}`

A month-keyed summary for the dashboard and profit report. Document ID is `YYYY-MM`. The document is created lazily by the first transaction that touches the month. A missing document means all values are zero.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `YYYY-MM`. |
| `pgId` | `string` | Parent PG ID. |
| `month` | `BillingMonth` | Same as document ID. |
| `rentBilledPaise` | `MoneyPaise` | Sum of `amountDuePaise` for non-void bills whose `billingMonth` is this month. |
| `rentOutstandingPaise` | `MoneyPaise` | Sum of `balancePaise` for unpaid or partial bills whose `billingMonth` is this month. |
| `rentCollectedPaise` | `integer` | Net rent received during this calendar month in the PG timezone: completed payments with method other than `deposit_adjustment`, minus reversals with `collectedMonth` in this month. This is a cash-basis figure. |
| `rentSettledFromDepositPaise` | `MoneyPaise` | Rent settled from deposit through `deposit_adjustment` entries dated in this month. This is not new cash. |
| `expensesTotalPaise` | `MoneyPaise` | Sum of active expenses with this `billingMonth`. |
| `expensesByCategory` | `map<category, MoneyPaise>` | Active expense totals by category. Missing keys mean zero. |
| `netProfitPaise` | `integer` | `rentCollectedPaise - expensesTotalPaise`. Can be negative. This is a cash-basis operating surplus, not accrual profit. |
| `updatedAt` | `Timestamp` | Last recalculation or increment. |

Why two kinds of month exist in one document:

- A payment made in December for a November bill lowers November's `rentOutstandingPaise` and raises December's `rentCollectedPaise`. One transaction updates both month documents plus the bill.
- A reversal in December lowers December's `rentCollectedPaise` and reopens the bill's balance, which raises the bill month's `rentOutstandingPaise`.
- `rentBilledPaise` is fixed for a month except when a bill for that month is created, adjusted, or voided.

No scheduled reset is required. Month rollover simply starts a new month document on first use. The nightly reconciliation job recomputes each month's stats from bills, payments, and expenses and overwrites drift.

Queries: direct lookup by month. A range of recent months orders by document ID descending with a limit, or the repository reads a fixed list of the last 12 month IDs. No composite index is needed.

### 6.7 `pgs/{pgId}/counters/{name}`

Per-PG number sequences. Client access is denied. Functions read and increment these documents inside the same transaction that consumes the number.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Counter name, for example `receipt_R_202612` or `creditNote_CN_202612`. |
| `pgId` | `string` | Parent PG ID. |
| `value` | `integer` | Last issued number. Starts at 0. |
| `updatedAt` | `Timestamp` | Last increment. |

Receipt numbers reset each month. They are unique within a PG, not globally across PGs. PDFs print the PG name so the number is unambiguous to the tenant.

### 6.8 `pgs/{pgId}/uniqueKeys/{key}`

A small lock collection for values that must be unique inside a PG. Client access is denied.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `roomNumber:{normalizedRoomNumber}`. |
| `pgId` | `string` | Parent PG ID. |
| `kind` | `"room_number"` | Extensible for future unique values. |
| `value` | `string` | Normalized value. |
| `targetId` | `string` | Room ID that holds the value. |
| `createdAt` | `Timestamp` | Creation time. |

Room create, rename, and delete check and update this lock in the transaction. Deleting or renaming a room releases the old key only when it still points to that room. This prevents two rooms in one PG from sharing a number, including under concurrent requests.

## 7. Root operational collections

### 7.1 `auditLogs/{logId}`

Append-only record of sensitive actions. Client writes are denied. Super Admin may read logs; PG Owners cannot read them. Logs never contain passwords, temporary passwords, full ID numbers, or file contents.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Auto ID. |
| `actorUid` | `string` | Auth UID, or `"system"` for scheduled and trigger work. |
| `actorRole` | `"super_admin" \| "pg_owner" \| "system"` | Role at action time. |
| `action` | `string` | Stable name such as `owner.create`, `payment.record`, `tenant.checkout`, `receipt.generate`. |
| `targetType` | `string` | `user`, `pg`, `tenant`, `payment`, `receipt`, and so on. |
| `targetId` | `string` | Affected document ID. |
| `pgId` | `string \| null` | PG scope when the action belongs to one PG. |
| `summary` | `string` | Short human-readable description without PII beyond display name if needed. |
| `metadata` | `map<string, string \| number \| boolean>` | Small non-sensitive details, for example amount in paise or channel. |
| `requestId` | `string \| null` | Correlation ID used in logs and error messages. |
| `createdAt` | `Timestamp` | Action time. |

### 7.2 `idempotencyKeys/{key}`

Prevents duplicate effects when a create or money callable is retried. Client access is denied.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `{uid}_{operation}_{clientKey}`. |
| `uid` | `string` | Actor UID. |
| `operation` | `string` | Callable name. |
| `clientKey` | `string` | UUID supplied by the client. |
| `status` | `"in_progress" \| "completed"` | `completed` is written with the business change in one transaction. `in_progress` is used only by commands with external side effects. |
| `resultRef` | `string \| null` | Path or ID of the main created or changed document. |
| `resultSummary` | `map<string, string \| number \| boolean> \| null` | Small response needed to answer a retry, for example payment ID and receipt ID. |
| `createdAt` | `Timestamp` | Claim time. |
| `expiresAt` | `Timestamp` | TTL field. Suggested retention: 7 days for payment commands, 24 hours for others. |

The Firestore TTL policy deletes expired keys. A retry with the same key returns the stored result instead of repeating the change. A different key is a new command.

## 8. Storage layout and metadata

All tenant files live under a PG path. The browser never chooses a path outside the owner's PG.

| Purpose | Path | Who uploads | Max size | Allowed types |
| --- | --- | --- | --- | --- |
| Tenant document | `pgs/{pgId}/tenants/{tenantId}/documents/{documentId}/{fileName}` | Owner, directly with Storage Rules | 10 MB | PDF, JPEG, PNG |
| Tenant photo | `pgs/{pgId}/tenants/{tenantId}/photo/{fileName}` | Owner, directly with Storage Rules | 2 MB | JPEG, PNG, WebP |
| Complaint photo | `pgs/{pgId}/complaints/{complaintId}/{photoId}.{ext}` | Owner, directly with Storage Rules | 5 MB | JPEG, PNG, WebP |
| Rent receipt or credit note | `pgs/{pgId}/receipts/{receiptId}.pdf` | Receipt worker only | Server-set | PDF |
| Temporary report export | `pgs/{pgId}/exports/{exportId}.{ext}` | Report function only | Server-set | PDF, XLSX |

- Direct upload rules require an active PG Owner, membership of `pgId`, an existing tenant or complaint in the same PG, a valid file type, and a size within the limit.
- Clients cannot write receipts or exports. Only the Admin SDK writes those paths.
- Clients do not read business files directly. Previews, downloads, and report links use signed URLs from a callable. Export objects are deleted one hour after creation.
- File names are sanitized to letters, digits, dash, underscore, and dot. The final object metadata is checked by the finalize callable; rules alone are not the only check.

## 9. Composite indexes

Single-field indexes are automatic. The composite indexes below cover every query planned by the repository layer. All are collection-scoped unless marked as a collection group.

| Collection | Fields in order | Query served |
| --- | --- | --- |
| `users` | `role ASC, createdAt DESC` | Admin owner list, newest first. |
| `pgs` | `ownerId ASC, createdAt DESC` | Admin PG list for one owner. |
| `rooms` | `floorId ASC, roomNumber ASC` | Rooms on a floor, sorted by room number. |
| `beds` | `roomId ASC, position ASC` | Beds in a room, in order. |
| `tenants` | `status ASC, currentAssignment.floorId ASC, currentAssignment.roomId ASC` | Active tenants with no dues filter, optionally filtered by floor and room. |
| `tenants` | `status ASC, hasDues ASC, currentAssignment.floorId ASC, currentAssignment.roomId ASC` | Active tenants filtered by paid/unpaid, optionally with floor and room. |
| `rentBills` | `tenantId ASC, billingMonth DESC` | Bills for one tenant, newest month first. |
| `rentBills` | `billingMonth ASC, status ASC, balancePaise DESC` | Unpaid list for a month, largest balance first. |
| `rentBills` | `status ASC, dueDate ASC` | Reminder candidates within one PG. |
| `rentBills` (collection group, `rentBills`) | `status ASC, dueDate ASC` | Reminder scheduler across all PGs. Server only. |
| `payments` | `tenantId ASC, paidAt DESC` | Payment history for one tenant, newest first. |
| `payments` | `collectedMonth ASC, paidAt DESC` | Monthly collection list and exports, newest first. |
| `checkouts` | `tenantId ASC, createdAt DESC` | Checkout history for one tenant. |
| `checkouts` | `status ASC, completedAt DESC` | Completed checkouts, newest first. |
| `documents` | `tenantId ASC, status ASC, uploadedAt DESC` | Active documents for one tenant, newest first. |
| `expenses` | `billingMonth ASC, expenseDate DESC` | Expenses for one month, newest date first. |
| `complaints` | `status ASC, createdAt DESC` | Complaints for one status or open-status set, newest first. |
| `complaints` | `tenantId ASC, createdAt DESC` | Complaints for one tenant. |
| `notices` | `status ASC, publishedAt DESC` | Published notices, newest first. |
| `reminders` | `billId ASC, createdAt DESC` | Reminder history for one bill. |

Index implementation notes:

- Commit these to `firestore.indexes.json` when implementation starts. Keep the JSON generated from the same list or checked against it.
- Each index uses `queryScope: "COLLECTION"`, except the `rentBills` reminder index which uses `collectionGroup: "rentBills"` and `queryScope: "COLLECTION_GROUP"`.
- Nested map fields use dotted paths in the index file, for example `currentAssignment.floorId`.
- Queries with optional filters always add equality clauses in the index's field order. A floor filter is always sent with a room filter. A missing optional clause is allowed by the index prefix only when it comes after all present fields.
- No client query runs across collection groups. Only the Admin SDK reminder scheduler uses the collection-group index.
- Tenant name and phone search is in memory on the filtered result. No full-text index is required in the first release.
- If a later query pattern is not listed here, add its matching composite index in the same change as the repository query. Do not ship a query that relies on a failing index link.

## 10. Denormalization decisions

Every denormalized value below is written only by Cloud Functions in the same transaction as its source change. The client never recomputes or writes these fields. A nightly reconciliation job recomputes them from source documents and repairs drift.

### 10.1 What is denormalized and why

| Denormalized data | Source of truth | Why it is copied | How it stays in sync |
| --- | --- | --- | --- |
| `users.pgIds` | `pgs.ownerId` | Rules need fast membership checks, and the PG switcher needs the owner's list without scanning `pgs`. | `createPg` appends the ID in the same transaction. Owner deletion is blocked while PGs exist. Reconciliation compares both sides. |
| `pgs.ownerName`, `pgs.ownerEmail` | `users.displayName`, `users.email` | Admin lists owners and PGs without joining user profiles. | `adminUpdateOwner` updates all PGs owned by that user in one transaction. |
| `pgs.counts` | Floors, rooms, beds, tenants, bills, complaints | The dashboard needs totals without reading every room and tenant. | Every occupancy, money, and complaint command increments or decrements the affected counters in its transaction. Reconciliation recomputes all fields. |
| `floors.roomCount`, `bedCount`, `occupiedBeds`, `vacantBeds` | Rooms and beds on the floor | Per-floor occupancy is shown on one screen and in the room setup tab. | Room and bed commands update floor counters in the same transaction. Reconciliation recomputes. |
| `rooms.occupiedBeds`, `vacantBeds`, `bedCount` | Beds in the room and `roomType` | Room cards and occupancy charts avoid loading every bed. | Bed assignment, move, checkout, and room changes update room counters. Reconciliation recomputes. |
| `beds.status`, `currentTenantId`, `currentTenantName`, `occupiedAt` | Active tenant assignment | The bed map needs one small document per bed to show occupancy and the tenant name. | `assignTenantToBed`, `moveTenant`, `completeCheckout`, and tenant rename update the bed, tenant, and counters together. Reconciliation fixes mismatches. |
| `tenants.currentAssignment.*`, `status` | Bed and room state | Tenant lists and filters show room and bed without extra reads. | Assignment commands write the tenant and bed together. Room rename updates active tenants in that room. Reconciliation compares against beds. |
| `tenants.outstandingPaise`, `hasDues` | `rentBills.balancePaise` | Paid/unpaid filters and tenant cards need equality filters on dues without reading all bills. | Bill create, adjust, void, payment, reversal, and checkout recompute the tenant totals from affected bills. Reconciliation sums all non-void bills. |
| `tenants.lastPayment` | Latest completed rent payment | Tenant lists show "last paid" without an extra query per tenant. | Payment and reversal update or recompute it from `payments`. Reconciliation reads the latest eligible payment. |
| `rentBills.tenantName`, room and bed snapshots | Tenant and room documents | Bills and reminder messages can print a name and room without joins. | Updated for unpaid or partial bills on tenant or room rename. Paid and void bills are historical snapshots and are not rewritten. |
| `monthlyStats` | Bills, payments, expenses | Dashboard totals, collection figures, and profit need one document per month instead of aggregating many rows on every load. | Every affecting command updates the relevant month documents in its transaction. Reconciliation recomputes each touched month. |
| `receipts.receiptNumber` | `counters` | The number is printed, searched, and shown without a second read. | The payment transaction reserves the number from `counters` and writes the receipt in the same transaction. |
| `documents.storagePath`, `tenants.photoPath` | Storage objects | Metadata gives typed, searchable references without listing Storage. | Finalize callables write the path after checking the object. Delete clears or soft-deletes only after the object is removed or scheduled. |
| `rentBills.reminderCount`, `lastReminderAt`, `lastReminderChannel` | Reminder logs | The dues list can show reminder status without reading a subcollection. | The reminder send or manual log function updates the bill only when the reminder reaches `sent`. Reconciliation can recount logs. |

### 10.2 Deliberate non-denormalizations

- Room rent is not copied to the tenant. Bills snapshot the rent when generated, so a rent change does not silently rewrite a tenant's agreed dues. The UI reads rent from the room.
- Tenant text search is not stored as prefix tokens yet. Fetching active tenants for one PG is bounded and text search runs in the repository on that result. Add tokens only if the scale target changes.
- Documents and complaint photos do not store download URLs. Signed URLs expire, so a stored URL would become stale and would also leak a bearer token into the database.
- Checkout settlement values are not copied to the tenant beyond `lastCheckoutId` and dates. The checkout document is the immutable record.

### 10.3 Sync paths in detail

**Room and bed setup**

```text
deleteRoom / createRoom / updateRoom
  room document (and beds, roomNumber lock)
  floor.roomCount, floor.bedCount, floor.vacantBeds
  pg.counts.totalRooms, totalBeds, vacantBeds
  affected monthly? none
```

**Assign tenant to bed** (transaction reads first, then writes)

```text
preconditions: PG active, actor is owner, bed vacant, tenant active with no assignment
  bed: occupied + tenant snapshot
  tenant: currentAssignment, status remains active
  room.occupiedBeds +1, room.vacantBeds -1
  floor.occupiedBeds +1
  pg.counts.occupiedBeds +1, vacantBeds -1, activeTenants +1
  current month's bill: create if missing
  receipt/... none
```

**Move tenant to another bed** (same PG only)

```text
preconditions: target bed vacant, tenant active
  old bed: vacant
  new bed: occupied
  tenant.currentAssignment = new assignment
  old room/floor: occupied -1, vacant +1
  new room/floor: occupied +1, vacant -1
  pg.counts.occupiedBeds unchanged
  open bills: keep their snapshot; owner adjusts if rent changes
```

**Record a payment**

```text
transaction reads: bill, tenant, PG, target monthlyStats documents, counter
  bill: amountPaid, balance, status, lastPaymentAt, paidAt
  payment: new completed entry
  receipt: pending with reserved number
  tenant: outstandingPaise, hasDues, lastPayment
  pg.counts: outstandingRentPaise, tenantsWithDues
  monthlyStats[bill month]: rentOutstandingPaise
  monthlyStats[collection month]: rentCollectedPaise, netProfitPaise
  audit log, idempotency key
  commit → receipt worker runs outside this transaction
```

**Expense change**

```text
transaction:
  create / update / void expense
  old month and new month monthlyStats: expensesTotalPaise, expensesByCategory, netProfitPaise
  audit log
```

### 10.4 Drift, repair, and limits

- A Firestore transaction is atomic across every Firestore document it touches. A failed payment cannot leave the bill paid but the tenant unpaid.
- Storage and external reminder providers are outside the transaction. They are handled with status fields, deterministic IDs, retries, and cleanup jobs.
- Multi-document transactions have a write limit (500 writes in a standard transaction). Every command is designed to touch a small fixed set of documents. Bulk operations, such as deleting a large room collection, are broken into small batches and are not exposed in the first release.
- The nightly `reconcilePgCounters` job recomputes PG, floor, and room counters from beds and tenants; recomputes tenant outstanding and `hasDues` from bills; validates bill paid amounts against payments; recomputes receipt counters from the highest issued receipt number; and recomputes the last few monthly stats from source records. Differences are logged with a request ID and repaired.
- Repair must never double-apply payments. It only recomputes derived fields from source documents. Payments and bills remain the financial source of truth.

## 11. Security model

The security model has one idea: **the client is allowed to read only its own data, and is never trusted to write business data**. Rules and Cloud Functions enforce the same access decisions in two places.

### 11.1 Custom claims and the user document

| Source | Used for | Why |
| --- | --- | --- |
| Custom claim `request.auth.token.role` | Coarse role: `super_admin` or `pg_owner`. | It is signed into the ID token and cannot be set by the client. It tells rules which branch of access to use. |
| `users/{request.auth.uid}` document | `role`, `status`, `mustChangePassword`, `pgIds`. | These values change while a token is alive. Rules read the document so a disable or password gate takes effect immediately, without waiting for token refresh. |
| Firebase Auth `disabled` flag and refresh-token revocation | Sign-in and session enforcement. | A disabled account cannot sign in or refresh its token. The user document check covers existing tokens during the short overlap. |

Both role values must agree: the token claim and `users.role` must both be `pg_owner` or both be `super_admin`. Membership is only in `users.pgIds`. Only the Admin SDK sets claims and writes user documents.

### 11.2 Firestore Security Rules approach

The following is the rule logic, not the final file. The real file will be small because it denies all client writes.

```text
signedIn()        = request.auth != null
profile()         = get(users/$(request.auth.uid)).data
profileActive()   = signedIn() && exists(users/$(request.auth.uid))
                    && profile().status == "active"

isOwner()         = profileActive()
                    && request.auth.token.role == "pg_owner"
                    && profile().role == "pg_owner"
                    && profile().mustChangePassword == false

isAdmin()         = profileActive()
                    && request.auth.token.role == "super_admin"
                    && profile().role == "super_admin"

ownsPg(pgId)      = isOwner() && pgId in profile().pgIds

/users/{uid}
  read   : isAdmin() || (signedIn() && request.auth.uid == uid)
  write  : false

/pgs/{pgId}
  read   : ownsPg(pgId) || isAdmin()
  write  : false

/pgs/{pgId}/{collection}/{docId}
  read   : ownsPg(pgId)
           && collection in [floors, rooms, beds, tenants, rentBills, payments,
                             receipts, checkouts, documents, expenses, complaints,
                             notices, reminders, monthlyStats]
  write  : false

/pgs/{pgId}/counters/{id}       read: false, write: false
/pgs/{pgId}/uniqueKeys/{id}     read: false, write: false
/auditLogs/{id}                  read: isAdmin(), write: false
/idempotencyKeys/{id}           read: false, write: false
```

Access matrix:

| Data | PG Owner | Super Admin | Client writes |
| --- | --- | --- | --- |
| Own `users/{uid}` profile | Read | Read all | Denied; functions only |
| Other owner profiles | Denied | Read | Denied |
| `pgs/{pgId}` root document | Read if member | Read all | Denied |
| Business data under own PG | Read allowed collections | Denied | Denied |
| Business data under another PG | Denied | Denied | Denied |
| `counters`, `uniqueKeys` | Denied | Denied | Denied |
| `monthlyStats` | Read for own PG | Denied | Denied |
| `auditLogs` | Denied | Read | Denied |
| `idempotencyKeys` | Denied | Denied | Denied |

Important properties:

- The rule never uses `resource.data.ownerId` or any owner field supplied in a document to decide access. Access comes from the path `pgId` and the server-owned user profile.
- The owner must be active, have the correct role in both places, have changed the temporary password, and have the PG in `pgIds`. A missing profile or stale claim denies access.
- Super Admin can read `users` and `pgs` only. This supports the owner list and the owner's PG list. Tenant PII, payments, documents, and expenses stay outside admin reach.
- List queries are allowed because the read rule depends on the path and the caller, not on each returned document. No rule uses `resource.data` to filter results, so there is no hidden-query problem.
- Rules read the user document for each request. Queries must still be limited and indexed as listed above. Keeping lists bounded keeps rule evaluation and read cost predictable.
- A disabled owner with an unexpired ID token is still denied because `profile().status` is no longer `active`. A user with `mustChangePassword = true` can read only their own user profile, which the password screen needs. They cannot read any PG data.
- Direct writes are denied everywhere, so rules do not need to validate field shapes. The trusted callables do that. If a later low-risk direct write is ever allowed, it must add rules that validate allowed keys, types, immutable fields, ownership, and server timestamp values. The default answer stays deny.

Rules tests to add later with the emulator will cover at least:

- Owner A cannot read or query Owner B's PG document or any subcollection.
- An owner cannot read another PG by guessing its ID.
- An owner with `mustChangePassword = true` cannot read even their own PG data.
- A disabled owner is denied with an otherwise valid token.
- A PG Owner cannot query `users` or `auditLogs`.
- Super Admin can read `users`, `pgs`, and `auditLogs`, but cannot read PG tenant or payment subcollections.
- Every direct client write to every collection fails, including a write with a valid owner path.

### 11.3 Storage Security Rules approach

Storage Rules use the same user and membership checks, plus path and upload checks. Cross-service `firestore.get` and `firestore.exists` read the user, tenant, and complaint documents.

```text
matchesUploadPath(pgId, tenantId, ...)
  = request.auth != null
    && firestore.get(users/request.auth.uid).data.status == "active"
    && firestore.get(users/request.auth.uid).data.role == "pg_owner"
    && request.auth.token.role == "pg_owner"
    && mustChangePassword == false
    && pgId in user.pgIds
    && firestore.exists(pgs/pgId/tenants/tenantId)

/ pgs/{pgId}/tenants/{tenantId}/documents/{documentId}/{fileName}
  allow write: if matchesUploadPath(...) && validDocumentFile()
  allow read: if false

/ pgs/{pgId}/tenants/{tenantId}/photo/{fileName}
  allow write: if matchesUploadPath(...) && validPhotoFile()
  allow read: if false

/ pgs/{pgId}/complaints/{complaintId}/photos/{photoId}
  allow write: if matchesUploadPath(pgId, complaint exists in same PG) && validComplaintPhoto()
  allow read: if false

/ pgs/{pgId}/receipts/{fileName}   allow read, write: if false   // Admin SDK only
/ pgs/{pgId}/exports/{fileName}   allow read, write: if false   // Admin SDK only

validDocumentFile()  = size <= 10 MB && contentType in [application/pdf, image/jpeg, image/png]
validPhotoFile()     = size <= 2 MB  && contentType in [image/jpeg, image/png, image/webp]
validComplaintPhoto()= size <= 5 MB  && contentType in [image/jpeg, image/png, image/webp]
```

Storage details:

- Rules cannot check that PDF bytes are really a PDF. The finalize callable reads object metadata after upload, rejects a mismatch, and removes the object. Content scanning is not part of the first release.
- Direct client reads are denied even for the owner's own files. The app asks a callable for a five-minute signed URL. The callable checks owner membership and, for documents, the document status before signing.
- Overwrite is possible only on an existing allowed upload path, for example replacing a tenant photo. Old photo objects are removed after the tenant document points to the new path. Documents are immutable after finalize; a new version is a new document ID.
- Receipts, credit notes, and exports are written only by functions. A signed URL for an export expires after one hour and the object is deleted by a scheduled cleanup.
- A missing tenant or complaint document, a path traversal attempt, a wrong content type, or an oversized file is rejected before any object is stored.

### 11.4 How Cloud Functions enforce the same model

Admin SDK calls bypass Firestore Rules. A bug in a callable is therefore a direct data breach or data corruption risk. The server follows the same checks again:

1. **Authenticate.** Require `request.auth`. Reject missing or malformed tokens.
2. **Check App Check** when enforcement is enabled.
3. **Resolve the actor fresh.** Read `users/{uid}`. Require `status = active`. For owners, require both claim and document role equal `pg_owner` and `mustChangePassword = false`. For admin callables, require both roles equal `super_admin`.
4. **Authorize the target.** For every PG command, it is not enough that the actor is an owner. Require `pgId in users.pgIds`. For nested IDs, load the tenant, room, bed, bill, or payment and verify its `pgId` matches and its parent relationships are valid. Never accept `ownerId` or `pgId` from the body as proof.
5. **Validate the input.** Use the shared Zod schema. Reject unknown keys, wrong types, out-of-range values, invalid dates, and malformed phone numbers. Strip fields the client should not set: totals, balances, statuses, counter values, owner IDs, timestamps, and denormalized counts.
6. **Re-read and enforce invariants inside the transaction.** Examples: bed must be vacant, tenant must be active, payment must not exceed bill balance, a draft checkout must belong to the tenant, adjustment cannot reduce a bill below paid amount, owner must have no PGs before deletion.
7. **Write only through repositories.** Services call server repositories; handlers do not scatter Admin SDK writes. All affected documents commit in one transaction.
8. **Record idempotency and audit.** Creation and money commands use a keyed idempotency document in the same transaction. Sensitive changes append an audit log with the actor and request ID. Passwords and file contents are never logged.
9. **Return only safe results.** Do not return password hashes, tokens, storage credentials, or another tenant's data in an error. Map unexpected failures to a generic error with the request ID.

Examples of server checks that the UI cannot bypass:

| Callable | Server-side checks beyond the wrapper |
| --- | --- |
| `adminCreateOwner` | Caller is active Super Admin. Email is not already in use. Password is generated on the server and never logged. `pgIds` starts empty. |
| `completeInitialPasswordChange` | Caller has `mustChangePassword = true`. Current password is verified through Identity Toolkit. New password meets the password policy and differs from the current one. Flag is cleared only after the password update succeeds. |
| `createPg` | Owner has no conflicting PG ID. `floorCount`, address, and contact are valid. Floors, owner `pgIds`, counters, audit, and idempotency key commit together. |
| `createRoom` | Floor belongs to the PG. Normalized room number is free in `uniqueKeys`. Rent is positive. Beds and counters are created in the same transaction. |
| `assignTenantToBed` | Bed is vacant and belongs to an active room in the same PG. Tenant is active and unassigned. Bed, tenant, room, floor, PG counters, and current bill commit together. |
| `moveTenant` | Tenant is active. Target bed is vacant and in the same PG. Source bed is the tenant's current bed. Counters and both rooms are updated together. |
| `recordPayment` | Actor owns the PG. Bill belongs to the tenant and PG. Bill is not void or paid. Amount is positive and no more than balance. Method is valid. Receipt number comes from the counter. Tenant, counters, and both monthly stats are updated together. |
| `reversePayment` | Original payment is completed, belongs to the PG, and is not already reversed. Reversal does not exceed original amount. Checkout deposit adjustments follow the checkout rule. Bill, tenant, stats, receipt status, and audit commit together. |
| `completeCheckout` | Draft belongs to the actor's PG and tenant. Tenant is active. Deposit, dues, deductions, and refund cannot produce a negative refund. Refund method is present when the refund is positive. Payments created from deposit and bed release commit together. |
| `getTenantFileUrl` | Actor owns the PG. Document belongs to a tenant in that PG and is active. URL expires in five minutes. |
| `adminDeleteOwner` | Caller is active Super Admin. Target has role `pg_owner` and no PG documents. Auth user and user profile are removed; audit is written. |
| Any report or export | Actor owns the PG. Requested date range and PG scope are enforced. Export path is fixed under the caller's PG. No cross-PG collection-group data is returned. |

### 11.5 Field validation summary

Validation runs in shared Zod schemas for the form, then again in the callable. The function is the authority.

| Data | Required check |
| --- | --- |
| Email | Valid address, trimmed and lowercased. Unique in Firebase Auth. |
| Phone | Accept common Indian formats, normalize to E.164 when a country code is known. Keep a display form only if needed. |
| Names and labels | Trimmed, non-empty, bounded length, no control characters. |
| Money input | Positive integer paise from the form conversion; reject negative, fractional, NaN, and values above a documented safe maximum. |
| Date-only | Real calendar date in `YYYY-MM-DD`; due date is in the billing month; joining and expense dates use the PG calendar. |
| Billing month | `YYYY-MM`, month 01 to 12. |
| Room number | 1 to 20 characters after trim, normalized key free in `uniqueKeys`. |
| Room type | Integer 1, 2, 3, or 4. |
| Floor count and floor number | Floor count 1 to 50; floor number 0 to `floorCount - 1`. |
| File upload | Allowed content type, size limit, sane file name, existing parent in the same PG. |
| Payment | Amount greater than zero and at most bill balance; method in the allowed enum; `paidAt` not in the future. Backdating is allowed and recorded with the actor and audit log. |
| Tenant status | Active tenants require a bed. Checked-out tenants require a completed checkout. |
| User-controlled totals | `amountDuePaise`, `balancePaise`, `outstandingPaise`, counts, and stats are always computed on the server. They are never accepted from the client. |

### 11.6 Session, token, and account hardening

- Disabling or deleting an owner calls `revokeRefreshTokens`. ID tokens are short-lived; the `users.status` check closes the gap until they expire.
- Custom claims are refreshed by the client after any function that changes a claim. Normal PG membership changes do not need a claim refresh because `pgIds` lives in the user document.
- App Check for Firestore, Storage, and callables is recommended for production and should be enforced after the web app is registered. Local and test environments use the emulator or a debug token.
- Super Admin sessions are never created by self-registration. There is no public admin sign-up page.
- Rules and functions both use default-deny behavior. A new collection is inaccessible until it is added to rules and to a server repository.
- Logs redact phone numbers, emails, file paths, and tokens where practical. Audit metadata never stores passwords or identity document contents.

## 12. Model decisions to confirm

The architecture decisions in [ARCHITECTURE.md](./ARCHITECTURE.md), section 12, also apply here. The model adds these specific choices:

1. **Bills are first-class documents.** Dues and "who has not paid" come from `rentBills`, not from a single status flag on the tenant. This supports partial payments, adjustments, and an audit trail.
2. **Payments are appended through one bill.** A payment applies to one bill and cannot exceed its balance. Overpayment credit is not modeled.
3. **Deposit adjustments during checkout create real payment entries.** Rent settled from the deposit is recorded with method `deposit_adjustment`. It is tracked separately from cash collected so profit is not overstated.
4. **A paid bill is a snapshot.** A later room move or rent change does not rewrite it. The owner adjusts an open bill if needed.
5. **Tenant search is in memory on a bounded result.** There is no search-token field in the first release. The target is up to about 1,000 active tenants per PG.
6. **Super Admin has no tenant data access.** If support access is needed later, add a separate, time-limited, audited mechanism. Do not widen the normal admin rules.
7. **Direct upload, signed download.** Owners upload documents and photos directly under Storage Rules. All reads of tenant files go through short-lived signed URLs from a callable.

The schema is ready for implementation after approval. No application code will be written before that approval.

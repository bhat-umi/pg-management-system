# PG Management System — Architecture

> Status: Step 1 design. No application code, packages, or Firebase project changes yet.
> Approval is required before implementation starts.

## 1. Purpose and scope

This document describes the architecture of a multi-PG management system for a Super Admin and PG Owners. It covers the layers, folder structure, authentication and authorization flow, routing, data access, error handling, and quality setup.

The full Firestore schema, indexes, denormalization, and security rules approach are in [DATA_MODEL.md](./DATA_MODEL.md).

### Fixed stack

| Area | Choice |
| --- | --- |
| UI | React 18, TypeScript strict mode, Vite |
| Routing | React Router v6 |
| Server state | TanStack Query v5 |
| Forms and validation | React Hook Form + Zod |
| Styling | Tailwind CSS + shadcn/ui |
| Backend | Firebase Auth, Firestore, Storage, Cloud Functions |
| Access control | Firestore Security Rules and Storage Security Rules |
| Unit tests | Vitest |
| Quality | ESLint + Prettier |

No alternative library replaces a fixed choice. Small helper libraries for PDF or Excel generation may be added later when those features are built.

### Roles

| Role | Entry point | What the role can do |
| --- | --- | --- |
| Super Admin | `/admin/*` | Create, edit, disable, and delete PG Owner accounts. See all owners and their PGs. |
| PG Owner | `/app/*` | Manage only the PGs assigned to the owner. Forced to change the temporary password on first login. |

Super Admin does not read tenant, payment, or document data. That data belongs to PG Owners. This follows least privilege.

## 2. System view

```mermaid
flowchart LR
  subgraph Browser["Browser: one React SPA"]
    UI["Pages and components"]
    Hooks["Feature hooks"]
    Services["Client services"]
    Repos["Repository adapters"]
    UI --> Hooks --> Services --> Repos
  end

  subgraph Firebase["Firebase project"]
    Auth["Firebase Auth"]
    FS["Cloud Firestore"]
    ST["Cloud Storage"]
    FN["Cloud Functions"]
  end

  Repos -->|"sign in, sign out, ID token"| Auth
  Repos -->|"read queries and one-time reads"| FS
  Repos -->|"callable commands"| FN
  Repos -->|"validated file uploads"| ST
  FN -->|"Admin SDK: read and write"| FS
  FN -->|"Admin SDK: signed URLs, objects"| ST
  FN -->|"Admin SDK: users, claims, revoke tokens"| Auth
  Auth -->|"Auth triggers"| FN
  FS -->|"Firestore triggers"| FN
```

### Read path and write path

| Operation | Path | Reason |
| --- | --- | --- |
| List, filter, dashboard, detail | UI → hook → service → Firestore repository → Firestore | Fast reads with TanStack Query caching. Rules protect every read. |
| Any business change | UI → hook → service → callable repository → Cloud Function → Firestore transaction | One trusted write path. Rules deny direct client writes. |
| File upload | UI → service → Storage with a restricted upload path → finalize callable | Rules inspect the upload. A function verifies the stored object and writes metadata. |
| File preview or download | UI → service → callable → short-lived signed URL → Storage | No permanent download token is stored. Access is checked on every request. |

The browser never imports Firebase from a page or component. All Firestore, Storage, Auth, and Functions SDK calls live in repository adapters.

## 3. Layers and dependency rules

```text
Page / component
      │  uses
      ▼
Feature hook (TanStack Query / form state)
      │  calls
      ▼
Client service (use-case logic, cache keys, error mapping)
      │  depends on interface
      ▼
Repository interface  ◀── implemented by ──  Firebase repository adapter
                                                   │
                                                   ▼
                                        Firebase SDK or callable
```

A command is different:

```text
UI → hook → service → command repository → callable → server service → server repository → Admin SDK → Firestore
```

### Layer responsibilities

| Layer | Owns | Must not do |
| --- | --- | --- |
| Pages and components | Rendering, loading and empty states, user input | Import Firebase, write query keys, contain business rules |
| Feature hooks | Query keys, caching, invalidation, mutation state, toast and redirect flow | Build Firestore paths, calculate money or balances |
| Client services | Use-case orchestration, permission-aware presentation logic, mapping errors to `AppError` | Import React or Firebase SDK |
| Repository interfaces | The data contract for a feature | Expose Firestore types such as `Timestamp`, `QuerySnapshot`, or `DocumentReference` |
| Repository adapters | Firebase SDK calls, document-to-model mapping, callable payloads | Contain business rules or UI state |
| Shared module | Constants, domain types, Zod schemas, pure money and date helpers | Import Firebase, React, or Node APIs |
| Cloud Functions | Trusted commands, transactions, denormalization, schedules, PDF and Excel jobs | Trust a role, owner ID, total, or status sent by the client |

### SOLID principles in this design

- **Single responsibility:** a repository reads or sends one data contract. A service owns one use case. A component renders one part of the UI.
- **Open/closed:** a new payment method extends enums, schemas, and handlers. It does not change the page structure.
- **Liskov substitution:** tests replace a repository interface with an in-memory fake. Services cannot tell the difference.
- **Interface segregation:** tenant, payment, and room repositories are separate small interfaces. A service does not depend on a large "database" interface.
- **Dependency inversion:** services receive repository interfaces in the constructor. A small factory wiring file supplies Firebase adapters in the app and fakes in tests.

### Dependency enforcement

ESLint import restrictions enforce the boundaries:

- `firebase/*` and `src/lib/firebase/*` can only be imported by files under `src/lib/firebase` and `features/*/repositories/firebase*.ts`.
- Pages and components cannot import a repository or a service directly. They use hooks.
- Hooks cannot import a Firebase adapter. They receive services from the feature module.
- `shared/**` cannot import from `src/**`, `functions/**`, or any Firebase package.
- `functions/src/**` cannot import browser code.

A violation fails lint. The check runs in the same command as the unit tests.

## 4. Folder structure

The structure is feature-based. Code that belongs to one feature stays together. Truly shared code lives in `shared`.

```text
pg-management/
├─ docs/
│  ├─ ARCHITECTURE.md
│  └─ DATA_MODEL.md
├─ shared/                              # Pure TypeScript, used by app and functions
│  ├─ constants/                        # Roles, limits, payment methods, error codes, enums
│  ├─ schemas/                          # Zod schemas for every form and callable input
│  ├─ types/                            # Domain models and DTOs shared across boundaries
│  └─ utils/                            # Money, date-only, billing-month, and text helpers
├─ src/
│  ├─ main.tsx
│  ├─ app/
│  │  ├─ router.tsx                     # Route table, lazy feature pages, guards
│  │  ├─ providers.tsx                  # QueryClient, AuthProvider, ThemeProvider, Toaster
│  │  └─ layouts/                       # AdminLayout, OwnerLayout, AuthLayout
│  ├─ features/
│  │  ├─ auth/
│  │  │  ├─ components/                 # LoginForm, ChangePasswordForm, guards
│  │  │  ├─ context/                    # AuthContext, AuthProvider, useAuth
│  │  │  ├─ hooks/                      # useLogin, useChangeInitialPassword, useSignOut
│  │  │  ├─ repositories/               # authRepository.interface.ts, firebaseAuthRepository.ts
│  │  │  ├─ services/                   # authService.ts, authService.test.ts
│  │  │  ├─ types/
│  │  │  └─ index.ts                    # Public feature exports
│  │  ├─ admin/
│  │  │  ├─ components/                 # OwnerTable, OwnerForm, TemporaryPasswordDialog
│  │  │  ├─ hooks/
│  │  │  ├─ pages/                      # AdminOwnersPage, AdminPgsPage
│  │  │  ├─ repositories/
│  │  │  ├─ services/                   # ownerAdminService.ts, tests
│  │  │  └─ index.ts
│  │  ├─ pg/
│  │  │  ├─ components/                 # PgSwitcher, PgSetupWizard, PgSettingsForm
│  │  │  ├─ context/                    # PgContext, PgProvider, useSelectedPg
│  │  │  ├─ hooks/
│  │  │  ├─ pages/
│  │  │  ├─ repositories/
│  │  │  ├─ services/
│  │  │  └─ index.ts
│  │  ├─ dashboard/
│  │  │  ├─ components/                 # StatCard, OccupancyChart, DefaulterList
│  │  │  ├─ hooks/                      # useDashboardSummary
│  │  │  ├─ pages/                      # DashboardPage
│  │  │  ├─ repositories/               # reads pgs/{id}, monthlyStats/{month}
│  │  │  ├─ services/                   # dashboardService.ts, tests
│  │  │  └─ index.ts
│  │  ├─ rooms/
│  │  │  ├─ components/                 # FloorTabs, RoomForm, BedGrid, RoomCard
│  │  │  ├─ hooks/
│  │  │  ├─ pages/
│  │  │  ├─ repositories/
│  │  │  ├─ services/                   # buildRoomQueries, tests
│  │  │  └─ index.ts
│  │  ├─ tenants/
│  │  │  ├─ components/                 # TenantForm, TenantTable, AssignmentDialog, TenantFilters
│  │  │  ├─ hooks/                      # useTenants, useAssignTenant, useMoveTenant, useCheckout
│  │  │  ├─ pages/                      # TenantListPage, TenantProfilePage
│  │  │  ├─ repositories/
│  │  │  ├─ services/                   # tenantService.ts, filters.ts, tests
│  │  │  └─ index.ts
│  │  ├─ documents/
│  │  │  ├─ components/                 # DocumentUploader, DocumentList, FilePreviewDialog
│  │  │  ├─ hooks/
│  │  │  ├─ repositories/               # upload adapter + callable adapter
│  │  │  ├─ services/                   # documentService.ts, file validation tests
│  │  │  └─ index.ts
│  │  ├─ payments/
│  │  │  ├─ components/                 # RecordPaymentDialog, PaymentTable, BillSummary
│  │  │  ├─ hooks/
│  │  │  ├─ pages/
│  │  │  ├─ repositories/
│  │  │  ├─ services/                   # paymentService.ts, receiptService.ts, tests
│  │  │  └─ index.ts
│  │  ├─ expenses/
│  │  │  ├─ components/                 # ExpenseForm, ExpenseTable, ProfitSummary
│  │  │  ├─ hooks/
│  │  │  ├─ pages/
│  │  │  ├─ repositories/
│  │  │  ├─ services/
│  │  │  └─ index.ts
│  │  ├─ complaints/
│  │  │  ├─ components/
│  │  │  ├─ hooks/
│  │  │  ├─ pages/
│  │  │  ├─ repositories/
│  │  │  ├─ services/
│  │  │  └─ index.ts
│  │  ├─ notices/
│  │  │  ├─ components/
│  │  │  ├─ hooks/
│  │  │  ├─ pages/
│  │  │  ├─ repositories/
│  │  │  ├─ services/
│  │  │  └─ index.ts
│  │  ├─ reminders/
│  │  │  ├─ components/                 # ReminderButton, ShareLinkDialog
│  │  │  ├─ hooks/
│  │  │  ├─ repositories/
│  │  │  ├─ services/                   # buildReminderMessage, tests
│  │  │  └─ index.ts
│  │  └─ reports/
│  │     ├─ components/
│  │     ├─ hooks/
│  │     ├─ repositories/
│  │     ├─ services/                   # export request and download flow, tests
│  │     └─ index.ts
│  ├─ components/
│  │  ├─ ui/                            # Generated shadcn/ui components
│  │  └─ common/                        # PageHeader, EmptyState, DataTable, MoneyText
│  ├─ contexts/                         # ThemeContext only; Auth and PG contexts stay in features
│  ├─ hooks/                            # useMediaQuery, useDebouncedValue, useOnlineStatus
│  ├─ lib/
│  │  ├─ firebase/                      # app, auth, firestore, storage, functions singletons
│  │  ├─ query/                         # queryClient, query key helpers, retry policy
│  │  ├─ errors/                        # AppError, normalizeError, error codes
│  │  └─ utils/                         # cn(), formatting helpers that need the app
│  ├─ styles/                           # Tailwind entry and theme variables
│  └─ test/                             # Vitest setup and shared test factories
├─ functions/
│  ├─ src/
│  │  ├─ index.ts                       # Exports every callable, trigger, and schedule
│  │  ├─ callable/                      # Authenticated wrapper, App Check, error mapping
│  │  ├─ features/
│  │  │  ├─ admin/                      # Owner lifecycle callables
│  │  │  ├─ auth/                       # Complete first-login password change
│  │  │  ├─ pgs/                        # Create, update, archive PG
│  │  │  ├─ rooms/                      # Floors, rooms, beds
│  │  │  ├─ tenants/                    # Create, assign, move, checkout
│  │  │  ├─ payments/                   # Bills, payments, reversals, receipts
│  │  │  ├─ expenses/
│  │  │  ├─ complaints/
│  │  │  ├─ notices/
│  │  │  ├─ reminders/
│  │  │  ├─ reports/                    # PDF and Excel generation
│  │  │  └─ stats/                      # Counters, monthly stats, reconciliation
│  │  ├─ scheduled/                     # Bill generation, reminders, reconciliation
│  │  ├─ triggers/                      # Receipt PDF worker, auth triggers if needed
│  │  └─ repositories/                  # Server-side Firestore and Storage adapters
│  ├─ test/                             # Function service unit tests with fake repositories
│  ├─ package.json
│  └─ tsconfig.json
├─ tests/
│  ├─ rules/                            # Firestore and Storage rules tests (emulator, later)
│  └─ e2e/                              # Small critical-path E2E set (later)
├─ firebase.json
├─ firestore.rules
├─ firestore.indexes.json
├─ storage.rules
├─ eslint.config.js
├─ prettier.config.js
├─ tsconfig.json
├─ tsconfig.node.json
├─ vite.config.ts
├─ vitest.config.ts
└─ package.json
```

### Feature module contract

Each feature exposes a small `index.ts`. Other features import only from that file. Inside a feature:

- `repositories/` contains the interface and Firebase adapter. UI code never imports them.
- `services/` contains business logic and is the only layer hooks call.
- `hooks/` contains TanStack Query hooks and form submit hooks.
- `components/` and `pages/` contain no direct data access.
- `*.test.ts` files sit next to the service they test, as requested.

## 5. Routing and role guards

Routes use `createBrowserRouter`. Lazy loading keeps the admin panel out of the owner bundle.

| Path | Access | Guard behavior |
| --- | --- | --- |
| `/login` | Public | Signed-in users go to their role home. |
| `/admin/login` | Public | Signed-in Super Admin goes to `/admin/owners`. A PG Owner is denied. |
| `/change-password` | Authenticated PG Owner with `mustChangePassword = true` | The only page an owner can use until the password is changed. |
| `/admin/owners` | `super_admin` | Admin only. |
| `/admin/pgs` | `super_admin` | Admin only. |
| `/app` | Active PG Owner with password changed | Redirects to `/app/pg/new` when no PG exists, otherwise to `/app/dashboard`. |
| `/app/pg/new` | Active PG Owner | PG setup wizard. |
| `/app/dashboard` | Owner with selected PG | Requires `PgProvider`. |
| `/app/rooms` | Owner with selected PG | Room and bed setup. |
| `/app/tenants` | Owner with selected PG | List, search, and filters. |
| `/app/tenants/:tenantId` | Owner with selected PG | Tenant profile, documents, payments, checkout. |
| `/app/payments` | Owner with selected PG | Dues, payment recording, history. |
| `/app/expenses` | Owner with selected PG | Expenses and profit summary. |
| `/app/complaints` | Owner with selected PG | Complaints and maintenance. |
| `/app/notices` | Owner with selected PG | Notice board. |
| `/app/reports` | Owner with selected PG | PDF and Excel exports. |
| `/app/settings` | Owner with selected PG | PG profile and settings. |
| `/app/forbidden` | Authenticated | Rendered when a signed-in role reaches a route it cannot use. |
| `*` | Public | Not-found page. |

### Guard components

Guards are small route wrappers. `withRoleGuard(Component, allowedRoles)` is the HOC form used by the route table. It composes the readable guards.

1. **`RequireAuth`** waits for the auth bootstrap to finish. It redirects signed-out users to the correct login page.
2. **`RequireRole`** checks the resolved role. A PG Owner on `/admin/*` gets `/app/forbidden`; a Super Admin on `/app/*` gets `/app/forbidden` with an admin return link.
3. **`RequirePasswordChanged`** sends an owner with `mustChangePassword = true` to `/change-password`. It also blocks any cached page render before data hooks run.
4. **`RequirePg`** checks that `PgProvider` has a valid selected PG. It sends an owner with no PG to `/app/pg/new`.

The login redirect is computed once from the auth state:

```text
signed out                    → /login or /admin/login
role = super_admin            → /admin/owners
role = pg_owner, must change  → /change-password
role = pg_owner, active       → /app
disabled or missing profile   → sign out with a clear message
```

`super_admin` never uses `PgProvider`. Owner pages render inside `OwnerLayout` with the PG switcher in the header. The admin panel renders inside `AdminLayout`.

## 6. Authentication and role flow

### 6.1 Source of truth

Two records work together:

| Record | Contents | Why it exists |
| --- | --- | --- |
| Firebase Auth user | UID, email, password, disabled flag, custom claim `role` | Proves identity and gives a verified token claim. |
| `users/{uid}` document | `role`, `status`, `mustChangePassword`, `pgIds`, display name | Carries mutable account state and PG membership. It can be checked in rules without waiting for a token refresh. |

The custom claim `role` is authoritative for role. The `users` document is authoritative for active status, the forced password gate, and PG membership. A request must pass both checks. The claim is never trusted on its own for account status.

`pgIds` is not stored in custom claims. This avoids stale membership after adding a PG and avoids token size growth. Rules read membership from the user document. Creating a PG updates `users/{uid}.pgIds` in the same transaction.

### 6.2 Bootstrapping the first Super Admin

There is no public route or callable that creates a Super Admin. An operator runs a one-time bootstrap script with service-account credentials. The script:

1. Finds or creates the Auth user.
2. Sets the custom claim `{ role: "super_admin" }`.
3. Writes `users/{uid}` with role, active status, and no PG list.
4. Records an audit log with the operator as actor.

The script is run manually by the project operator. Its credentials are not part of the app.

### 6.3 Super Admin lifecycle of a PG Owner

```mermaid
sequenceDiagram
  participant A as Super Admin UI
  participant F as Callable: adminCreateOwner
  participant Auth as Firebase Auth
  participant DB as Firestore
  A->>F: name, email, phone + idempotency key
  F->>F: require active super_admin claim and user doc
  F->>F: validate input with shared Zod schema
  F->>Auth: createUser(email, strong random temporary password)
  F->>Auth: setCustomUserClaims(role = pg_owner)
  F->>DB: transaction: create users/{uid}, audit log, idempotency result
  F-->>A: owner summary + temporary password (shown once)
```

- The temporary password is generated in the function with a cryptographically secure random source. It is returned once to the admin, never stored in Firestore, never logged, and never written to audit metadata.
- The admin shares the credentials out of band. No email provider is required for this step.
- **Edit owner:** a callable updates display name, phone, and optionally email through the Admin SDK. Email is updated in Auth and the user document together. Denormalized owner name and email on `pgs` are updated in the same transaction.
- **Disable owner:** a callable sets `users.status = disabled`, sets Auth `disabled = true`, and calls `revokeRefreshTokens(uid)`. Rules reject the owner immediately because they read the user document. Existing ID tokens stop working as soon as the user document changes.
- **Enable owner:** reverses the disabled flag. A disabled owner cannot sign in while disabled.
- **Delete owner:** allowed only when the owner has no PGs. The callable blocks otherwise, so financial and tenant records are never orphaned. Deletion removes the Auth user and the user document, revokes tokens, and writes an audit log. The admin must delete or otherwise resolve the PG first; this design does not cascade-delete PG data.
- **Temporary password reissue:** if an owner loses the first temporary password, the admin can generate a new one. It resets the password, sets `mustChangePassword = true`, and revokes existing sessions.

### 6.4 Forced first-login password change

The app can hide pages, but hiding is not security. The gate is enforced in rules and functions.

1. Admin creates the owner with `mustChangePassword = true` and a temporary password.
2. Owner signs in at `/login` with email and temporary password.
3. Auth provider loads `users/{uid}` and sees `mustChangePassword = true`. The router sends the owner to `/change-password`. No business reads run.
4. Owner submits current and new password. The form validates both with the shared schema.
5. The app calls the `completeInitialPasswordChange` callable.
6. The function verifies the current password by calling the Identity Toolkit password sign-in endpoint with the Firebase Web API key. It does not log either password.
7. On success, the function updates the password with the Admin SDK, sets `mustChangePassword = false`, writes an audit log, and returns success.
8. The app forces an ID token refresh, reloads the user profile, and routes to `/app`.

Why a callable instead of the client `updatePassword` method? The client could claim it changed the password without doing so. Verifying the old password and updating through the Admin SDK gives one trusted gate.

If the temporary password is lost before this step, the owner cannot use email reset to bypass the gate. Email reset changes the password, but the `mustChangePassword` flag stays true. The owner still must complete the change flow or ask the admin for a new temporary password.

### 6.5 Auth context

`AuthProvider` wraps the whole app. Its states are explicit:

```text
bootstrapping
  → signed_out
  → needs_password_change
  → authenticated { uid, email, role, displayName, pgIds }
```

It owns one Auth state subscription. On sign-in it loads the profile document and watches it so that an admin disabling the account or changing membership is reflected. On sign-out or account deletion it:

- clears the Auth session,
- cancels active queries,
- removes all TanStack Query caches,
- resets PG selection,
- redirects to the correct login page.

It also subscribes to ID token changes and refreshes claims after a function that changes a claim. No component reads the raw Firebase Auth object.

### 6.6 Selected PG context

`PgProvider` sits inside the authenticated owner area. It:

1. Loads summaries for the owner's PG IDs from `users.pgIds`.
2. Stores the selected PG ID in local storage under a user-specific key. A shared device therefore does not leak one owner's selection to another.
3. Validates the stored ID against current membership. An invalid, archived, or removed PG is replaced by the first active PG.
4. Exposes `{ selectedPgId, selectedPg, pgs, isLoading, selectPg, refreshPgs }`.
5. Adds `X-PG-ID` only through repository command parameters. Functions still verify membership from the user document. The selected PG is never treated as proof of permission.

All TanStack Query keys include `pgId`, for example `["pg", pgId, "tenants", "list", filters]`. Switching PG shows only that PG's cache. Logout clears everything. This avoids cross-PG cache leaks.

When an owner creates a PG through the wizard, a function adds the PG ID to `pgIds` in the same transaction. `PgProvider` refreshes, selects the new PG, and the router opens room setup.

## 7. Server state, forms, and UI behavior

### TanStack Query

Query keys are built by typed factories in each feature. Every PG-scoped key starts with `["pg", pgId]`. Mutation hooks invalidate only the affected keys and the dashboard summary.

| Mutation | Typical invalidations |
| --- | --- |
| Add or edit room, add or remove floor | floors, rooms, beds, dashboard |
| Create, assign, move, or check out tenant | tenants, rooms, beds, floors, dashboard, dues, checkouts |
| Record or reverse payment | payments, bills, tenant detail, monthly stats, dashboard, reminders |
| Generate receipt | receipt detail only; PDF finishes asynchronously |
| Add, edit, or void expense | expenses, monthly stats, dashboard |
| Complaint change | complaints, dashboard |
| PG settings change | selected PG summary and settings |

Global defaults: no retry for validation, permission, or not-found errors; at most two short retries for transient network errors. The app shows cached data while a background refetch runs. A global online status banner stops submits while offline. No write is queued offline because money and occupancy commands need server confirmation.

Reads use one-time fetches. A Firestore snapshot adapter can be added later inside the repository without changing services or hooks. Default refetch on window focus is enough for the first release.

### Forms

React Hook Form owns field state. Zod schemas from `shared/schemas` are the single source of validation for the form, the client service, and the callable. The UI displays field errors from the shared schema. Server errors map back to field errors when the error includes a field path.

### Money, dates, and time

- All money is stored and calculated as integer paise. There is no floating-point arithmetic. Formatting to rupees happens only in the view layer.
- Instants such as payment time and creation time are Firestore `Timestamp` values written by Cloud Functions.
- Calendar-only values such as joining date, due date, and checkout date are `YYYY-MM-DD` strings. A timezone conversion never shifts them.
- Billing months are `YYYY-MM` strings.
- Each PG has a timezone, default `Asia/Kolkata`. Functions use it to decide "today", month rollover, and the collection month of a payment.

### Mobile, theme, and PWA

- Layouts are mobile-first. Tables become stacked cards below the `md` breakpoint. Primary actions stay within thumb reach. Dialogs become bottom sheets on small screens where shadcn/ui supports it.
- Dark mode uses a `class` strategy on the root element. The choice is saved per device. Charts and PDFs use accessible contrast.
- PWA support is optional and comes after the core flows. The manifest and service worker cache the app shell and the last-viewed data. They never queue money writes offline. A read-only offline cache must be cleared on logout.

## 8. Cloud Functions design

Functions are the only write path for business data. They run with the Admin SDK, which bypasses Security Rules. The function wrapper and services are therefore the security boundary on the server.

### Command wrappers

Every callable uses one wrapper that:

1. Requires a verified Auth context.
2. Enforces App Check when enabled.
3. Loads the actor's `users` document. It requires `status = active`.
4. For PG commands, checks the role and checks that `pgId` is in `pgIds`. It requires `mustChangePassword = false`.
5. Validates the payload with the shared Zod schema. The schema strips unknown keys.
6. For admin commands, requires `role = super_admin` from the token and an active user document with that role.
7. Derives the actor ID from `request.auth.uid`. The client never supplies `ownerId`, `recordedBy`, totals, balances, or status.
8. Runs the use case, usually in one Firestore transaction.
9. Writes an audit record for sensitive actions.
10. Maps domain errors to a small set of callable error codes.

App Check is strongly recommended for production. Enforcement is switched on after the web app is registered. A local emulator environment can use the App Check debug token.

### Idempotency

Money and creation callables accept a client-generated `idempotencyKey` (UUID). In the same transaction as the business change, the function claims `idempotencyKeys/{uid}_{operation}_{key}` and stores the result reference. A retry with the same key returns the first result instead of charging twice or creating a duplicate. Keys expire through a Firestore TTL policy. Commands with deterministic document IDs, such as bill creation and reminder logs, are also naturally idempotent.

### Command surface

The names below are the planned callable contract. Names may be adjusted only with a clear reason before implementation.

| Area | Callables |
| --- | --- |
| Admin owner lifecycle | `adminCreateOwner`, `adminUpdateOwner`, `adminDisableOwner`, `adminEnableOwner`, `adminDeleteOwner`, `adminReissueTemporaryPassword` |
| First login | `completeInitialPasswordChange` |
| PG | `createPg`, `updatePg`, `updateFloorCount`, `updatePgSettings` |
| Rooms | `createRoom`, `updateRoom`, `deleteRoom` |
| Tenants | `createTenant`, `updateTenant`, `assignTenantToBed`, `moveTenant`, `startCheckout`, `completeCheckout`, `cancelCheckoutDraft` |
| Documents | `finalizeTenantDocument`, `deleteTenantDocument`, `finalizeTenantPhoto`, `getTenantFileUrl`, `getReceiptFileUrl` |
| Payments | `ensureRentBill`, `adjustRentBill`, `voidRentBill`, `recordPayment`, `reversePayment`, `retryReceipt` |
| Expenses | `createExpense`, `updateExpense`, `voidExpense`, `finalizeExpenseReceipt`, `getExpenseReceiptUrl` |
| Complaints | `createComplaint`, `updateComplaint`, `addComplaintPhoto`, `updateComplaintStatus` |
| Notices | `createNotice`, `updateNotice`, `publishNotice`, `archiveNotice` |
| Reminders | `logManualReminder`, `sendRentReminder` (only when a provider is configured) |
| Reports | `exportReport` |
| Stats | `reconcilePgCounters` (admin/operator repair; nightly schedule is the normal path) |

### Scheduled and triggered work

| Job | Trigger | Job behavior |
| --- | --- | --- |
| Ensure monthly bills | Daily per PG timezone, plus on assignment and on demand | Creates missing bills for active tenants with deterministic IDs. A late joiner gets the current month's bill. Proration is a manual adjustment unless approved later. |
| Rent reminders | Scheduled once per day | Finds unpaid or partial bills inside the configured reminder window. Deduplicates by bill, date, and channel. Uses a provider adapter; without provider credentials it only prepares manual share links. |
| Receipt PDF worker | Firestore create trigger on a pending receipt | Renders the PDF, stores it under the PG receipt path, and marks the receipt `generated` or `failed`. Retry is idempotent. |
| Reconciliation | Nightly | Recomputes counters, bill balances, tenant outstanding sums, and monthly stats from source records. It repairs drift and reports mismatches. |
| Stale upload cleanup | Scheduled | Deletes unreferenced temporary upload objects older than the allowed upload window. |

### Denormalization writes

Counters and summaries are not updated by the client and are not separated into "best effort" background jobs. Each callable updates all affected documents in one Firestore transaction:

```text
recordPayment
  payment document
  rent bill (amount paid, balance, status)
  tenant (outstanding, hasDues, lastPayment)
  PG counts and affected room/floor counts when occupancy changes
  monthlyStats for the bill's billing month and for the collection month
  receipt placeholder
  counter for the receipt number
  audit log and idempotency claim
```

If any write fails, all Firestore changes roll back. Storage is outside the transaction, so receipt PDF generation and uploads use explicit status fields, idempotent retries, and cleanup jobs. The reconciliation job covers partial external work and any future bug.

### PDF, Excel, and providers

- Receipts, reports, and settlement summaries are generated on the server. PDFs are stored in Cloud Storage only where they need to persist as documents. Temporary exports use a short-lived signed URL and are deleted later.
- Invoice and report numbers come from per-PG counters inside a transaction.
- Reminder delivery sits behind a small provider interface (`sendWhatsApp`, `sendSms`, `sendEmail`). Provider choice, credentials, and message templates live in function secrets and configuration, not in Firestore or the browser. The data model already stores a reminder log per bill.
- No AI or analytics service is part of this design.

## 9. Error handling

All layers use one error shape:

```text
AppError
  code        stable machine code, for example PG_NOT_FOUND or PAYMENT_EXCEEDS_BALANCE
  message     safe English message for the user
  fieldErrors optional map of field to message
  cause       original error, kept for logging, never rendered
```

- Adapters translate Firebase error codes and `HttpsError` codes into `AppError`.
- Services add domain errors and never show raw SDK messages.
- Hooks choose retry and invalidation behavior from `code`, not from message text.
- The UI shows a toast for command failures, inline field errors for validation, and a full-page state for failed page loads.
- An `ErrorBoundary` wraps the root router and each feature layout. The boundary shows a recovery action, logs a redacted error, and offers "Reload" and "Go to dashboard". It never displays stack traces or PII.
- Unknown server errors return a generic message with a request ID. The request ID links to the server log.
- Rules denials show a permission message. They are not retried.

## 10. Quality setup

### Unit tests with Vitest

Service tests are the main unit test layer. They use fake repositories and a fixed clock. Tests do not need the network or a Firebase project.

| Area | Example service cases |
| --- | --- |
| Auth | forced password gate, disabled user, missing profile, role redirect |
| Tenant filter | paid/unpaid, floor, room, combined filters, text search, empty result |
| Payments | amount greater than balance rejected, partial payment, full payment, overpayment, reversal, deposit adjustment exclusion from cash collected |
| Dues | unpaid to partial to paid transitions, void bill rules, multiple months outstanding |
| Occupancy | assign, move, checkout, counters remain consistent, move to occupied bed rejected |
| Rooms | bed labels and count from sharing type, room shrink blocked by occupied bed, rent change does not rewrite issued bills |
| Checkout | refund formula, deposit less than dues, deduction limit, no negative refund |
| Dates and money | timezone month edge, paise rounding, date formatting, due-date rules |
| File validation | file size, type, extension, path safety |
| Reports and reminders | date range boundaries, message content, deduplication keys |

Later phases add emulator tests for the repository adapters and Security Rules. Those tests are integration checks, not replacements for service unit tests. A small end-to-end set covers login, PG creation, tenant assignment, and payment.

### ESLint and Prettier

- ESLint uses the flat config with TypeScript type-aware rules, React Hooks rules, import order, and the boundary restrictions in section 3.
- `strict` is on in every TypeScript config. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are recommended for new code.
- Prettier owns formatting. ESLint does not contain style rules.
- `npm run check` will run typecheck, lint, format check, and unit tests. A pre-commit hook runs the fast subset. CI runs the full check.
- Rules tests, when added later, use the Firebase Emulator Suite and run in CI separately because they need Java and emulator startup time.

## 11. Security architecture summary

The detailed model is in [DATA_MODEL.md](./DATA_MODEL.md), section 11. The key architectural choices are:

- Custom claim `role` gives the role. The user document gives current status, password gate, and PG membership. Rules require both.
- Owners read only documents under PGs in their `pgIds`. Super Admin reads owner and PG metadata only.
- Direct client writes to Firestore are denied for every business collection. All changes go through authenticated, validated callables.
- Storage upload rules allow only a PG Owner to upload tenant documents and photos into the matching PG and tenant path, with content-type and size limits. Downloads use short-lived signed URLs from a callable.
- Admin SDK code checks the same rules as the client rules. It validates input, derives actor identity from Auth, checks membership again at write time, and uses transactions.
- Secrets never appear in the client bundle. Provider keys and the Web API key used by the server-only password verification live in function configuration.

## 12. Decisions for owner confirmation

These choices are used in both documents. They can be changed now at low cost, before code exists.

1. **Delete owner rule:** deleting an owner is blocked while the owner still has PGs. Disabling is always available. This protects tenant and payment history.
2. **No Super Admin tenant access:** Super Admin sees owners and PG metadata, not tenants, payments, or documents.
3. **All business writes go through Cloud Functions:** direct client Firestore writes are denied. Reads still go directly to Firestore through repositories.
4. **First-login password change is server-verified:** the temporary password is not accepted as the final password; the change is done in a callable.
5. **Money in paise:** amounts are stored as whole paise, not rupees with decimals.
6. **Floor numbering:** floors are numbered from 0, where 0 is "Ground Floor". This matches buildings that have a ground floor plus N upper floors. The setup wizard still asks for the total number of floors.
7. **Billing defaults:** a full month's rent is billed on joining, with a manual adjustment for partial months. No automatic proration in the first release.
8. **Super Admin reads only metadata:** the admin panel does not open tenant records. Support access, if ever needed, should be a separate audited tool.

## 13. Out of scope for the current step

No app scaffold, dependencies, Firebase configuration, rules files, functions, or tests are created in this turn. The next turn starts only after approval of this document and `DATA_MODEL.md`.

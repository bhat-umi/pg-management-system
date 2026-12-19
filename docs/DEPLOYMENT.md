# Deployment guide

## 1. Create the Firebase project

1. Create a Firebase project in the Firebase console.
2. Upgrade to the Blaze plan if you need Cloud Functions.
3. Add a Web app and copy its config values.

## 2. Enable authentication

1. In Firebase Console, open Authentication.
2. Enable the Email/Password provider.
3. Keep the default settings unless your organization requires otherwise.

## 3. Configure environment files

1. Copy `.env.example` to `.env.local`.
2. Fill in the Firebase web app values:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
3. Set any app-specific values required by your hosting target.

## 4. Install dependencies

```bash
npm install
npm --prefix functions install
```

## 5. Deploy Firestore rules and indexes

```bash
npx firebase deploy --only firestore:rules,firestore:indexes,storage
```

## 6. Deploy Cloud Functions

```bash
npm --prefix functions run build
npx firebase deploy --only functions
```

## 7. Create the first Super Admin

Use the bootstrap script documented in `docs/ARCHITECTURE.md` or the project's admin tooling:

```bash
npm --prefix functions run bootstrap:admin -- admin@example.com "Super Admin"
```

Provide the Super Admin email, temporary password, and display name when prompted. The user must change the temporary password on first sign-in.

## 8. Set the Firestore TTL

1. In Firebase Console, open Firestore Database.
2. Create or verify the TTL policy for the `idempotencyKeys` collection using the `expiresAt` field.
3. Set the TTL to delete expired idempotency records automatically.

## 9. Switch the app from demo mode to live

1. Ensure `.env.local` contains the real Firebase web app values.
2. Restart the dev server or rebuild the app:

```bash
npm run build
```

3. Open the app without the demo toggle. Demo mode is controlled in browser storage and is off by default for live builds.
4. Sign in with the Super Admin account created in step 7.
5. Create the first PG and PG Owner from the Super Admin console.

## 10. Verify go-live

1. Sign in as the Super Admin.
2. Create a PG and a PG Owner.
3. Sign in as the PG Owner.
4. Add a room, bed, and tenant.
5. Record a payment and confirm the receipt downloads.
6. Add an expense, upload a receipt, and confirm the five-minute link opens it.
7. Confirm expenses, complaints, notices, reminders, and reports load.
"
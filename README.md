# PG Manager

PG Manager helps PG owners manage rooms, tenants, rent, expenses, complaints, notices, reminders, and reports.

## Run the demo

1. Install dependencies:

   ```bash
   npm install
   npm --prefix functions install
   ```

2. Start the app:

   ```bash
   npm run dev
   ```

3. Open the app and sign in with the demo owner:

   - Email: `owner@demo.pgmanager.app`
   - Password: `DemoOwner#2026`

   The super admin demo login is:

   - Email: `admin@demo.pgmanager.app`
   - Password: `DemoAdmin#2026`

Demo mode stores sample data in the browser. Use "Reset sample data" or "Exit demo mode" in the banner to switch back.

## Go live

Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). It covers Firebase project setup, authentication, environment files, rules, indexes, Cloud Functions, Super Admin bootstrap, TTL setup, and switching from demo mode to live mode.

## PWA note

The app has a web manifest and an install prompt. It does not use a service worker, so it does not cache pages for offline use. This avoids stale assets in demo and preview mode.

## Checks

```bash
npm run check
npm run build
```

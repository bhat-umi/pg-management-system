import type { UserRole } from '@shared/constants/auth';

export const DEMO_MODE_KEY = 'pgm:demoMode';
export const DEMO_SESSION_KEY = 'pgm:demoSession';

export const DEMO_LOGINS = {
  owner: {
    uid: 'demo-owner',
    email: 'owner@demo.pgmanager.app',
    password: 'DemoOwner#2026',
    label: 'Demo PG Owner',
    name: 'Asha Rao',
  },
  admin: {
    uid: 'demo-admin',
    email: 'admin@demo.pgmanager.app',
    password: 'DemoAdmin#2026',
    label: 'Demo Super Admin',
    name: 'Demo Admin',
  },
} as const;

export type DemoRole = keyof typeof DEMO_LOGINS;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The mode switch still works through the reload path when storage fails.
  }
}

export function isDemoMode(): boolean {
  return readStorage(DEMO_MODE_KEY) === 'true';
}

export function getDemoSessionUid(): string | null {
  const raw = readStorage(DEMO_SESSION_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as { uid?: unknown };
    return typeof parsed.uid === 'string' ? parsed.uid : null;
  } catch {
    return null;
  }
}

export function setDemoSession(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ uid }));
    } else {
      localStorage.removeItem(DEMO_SESSION_KEY);
    }
  } catch {
    // Session changes are not possible without storage.
  }
}

/** Turn on demo mode, sign in the chosen demo account, and reload at its home. */
export function signInDemo(role: DemoRole): void {
  writeStorage(DEMO_MODE_KEY, 'true');
  setDemoSession(DEMO_LOGINS[role].uid);
  const target = role === 'admin' ? '/admin/owners' : '/app';
  window.location.assign(target);
}

/** Leave demo mode, clear the demo session and sample data, and reload to login. */
export function exitDemoMode(): void {
  try {
    localStorage.removeItem(DEMO_MODE_KEY);
    localStorage.removeItem(DEMO_SESSION_KEY);
    localStorage.removeItem('pgm:demoDb:v1');
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('pgm:selectedPg:')) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Reload still happens; storage cleanup is best effort.
  }
  window.location.assign('/login');
}

export function resetDemoData(): void {
  try {
    localStorage.removeItem('pgm:demoDb:v1');
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('pgm:selectedPg:')) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Reload still reseeds in memory.
  }
  window.location.reload();
}

export function demoRoleForUid(uid: string): UserRole | null {
  if (uid === DEMO_LOGINS.owner.uid) return 'pg_owner';
  if (uid === DEMO_LOGINS.admin.uid) return 'super_admin';
  return null;
}

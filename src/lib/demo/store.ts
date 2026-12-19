import { clearDemoReceiptFiles } from './receiptFiles';
import { createDemoSeed } from './seed';
import type { DemoDb } from './types';

export const DEMO_DB_KEY = 'pgm:demoDb:v1';

let cache: DemoDb | null = null;

function persist(db: DemoDb): void {
  try {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  } catch {
    // Demo data still works for this session when storage is unavailable.
  }
}

export function getDemoDb(): DemoDb {
  if (cache) {
    return cache;
  }

  try {
    const stored = localStorage.getItem(DEMO_DB_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<DemoDb>;
      if (parsed.version === 1 && Array.isArray(parsed.pgs) && Array.isArray(parsed.tenants)) {
        cache = parsed as DemoDb;
        return cache;
      }
    }
  } catch {
    // Fall through to a fresh seed when stored data is unreadable.
  }

  cache = createDemoSeed();
  persist(cache);
  return cache;
}

export function saveDemoDb(db: DemoDb): void {
  cache = db;
  persist(db);
}

export function updateDemoDb<T>(mutator: (db: DemoDb) => T): T {
  const db = getDemoDb();
  const result = mutator(db);
  saveDemoDb(db);
  return result;
}

export function resetDemoDb(): void {
  clearDemoReceiptFiles();
  cache = null;
  try {
    localStorage.removeItem(DEMO_DB_KEY);
  } catch {
    // Nothing else to clear.
  }
}

export function newDemoId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

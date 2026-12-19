import { FieldValue, type DocumentData } from 'firebase-admin/firestore';

import { db } from './firebase';

export type AuditActorRole = 'super_admin' | 'pg_owner' | 'system';
export type AuditMetadata = Record<string, string | number | boolean>;

export interface AuditEntry {
  actorUid: string;
  actorRole: AuditActorRole;
  action: string;
  targetType: string;
  targetId: string;
  pgId?: string | null;
  summary: string;
  metadata?: AuditMetadata;
  requestId?: string | null;
}

export function newAuditRef() {
  return db.collection('auditLogs').doc();
}

export function createAuditData(entry: AuditEntry): DocumentData {
  return {
    actorUid: entry.actorUid,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    pgId: entry.pgId ?? null,
    summary: entry.summary,
    metadata: entry.metadata ?? {},
    requestId: entry.requestId ?? null,
    createdAt: FieldValue.serverTimestamp(),
  };
}

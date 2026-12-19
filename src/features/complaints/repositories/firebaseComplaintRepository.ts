import {
  collection,
  getDocs,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';

import type { ComplaintDetails } from '@shared/types/complaints';

import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type {
  ComplaintRepository,
  CreateComplaintCommand,
  UpdateComplaintStatusCommand,
} from './complaintRepository.interface';

function toPlain<T>(value: unknown): T {
  if (value instanceof Timestamp) return value.toDate().toISOString() as T;
  if (Array.isArray(value)) return value.map((item) => toPlain<unknown>(item)) as T;
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = toPlain<unknown>(entry);
    }
    return result as T;
  }
  return value as T;
}

function mapDocument<T>(id: string, data: DocumentData): T {
  return { ...toPlain<T>(data), id };
}

export const firebaseComplaintRepository: ComplaintRepository = {
  async listComplaints(pgId, status) {
    try {
      const db = getFirebaseDb();
      const base = collection(db, 'pgs', pgId, 'complaints');
      const q =
        status && status !== 'all' ? query(base, where('status', '==', status)) : query(base);
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map((doc) => mapDocument<ComplaintDetails>(doc.id, doc.data()));
      return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listComplaintsForTenant(pgId, tenantId) {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'pgs', pgId, 'complaints'),
          where('tenantId', '==', tenantId),
        ),
      );
      const items = snapshot.docs.map((doc) => mapDocument<ComplaintDetails>(doc.id, doc.data()));
      return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createComplaint(input: CreateComplaintCommand) {
    try {
      return await callFunction<CreateComplaintCommand, ComplaintDetails>('createComplaint', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updateComplaintStatus(input: UpdateComplaintStatusCommand) {
    try {
      return await callFunction<UpdateComplaintStatusCommand, ComplaintDetails>(
        'updateComplaintStatus',
        input,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { ComplaintDetails } from '../../../../shared/types/complaints';

import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { toIsoString } from '../pg/helpers';

function readString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function complaintFromData(
  complaintId: string,
  raw: Record<string, unknown>,
): ComplaintDetails {
  return {
    id: complaintId,
    pgId: typeof raw.pgId === 'string' ? raw.pgId : '',
    tenantId: readString(raw.tenantId),
    tenantName: readString(raw.tenantName),
    floorId: readString(raw.floorId),
    floorNumber: readNumber(raw.floorNumber),
    roomId: readString(raw.roomId),
    roomNumber: readString(raw.roomNumber),
    category: raw.category as ComplaintDetails['category'],
    title: typeof raw.title === 'string' ? raw.title : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    priority: raw.priority as ComplaintDetails['priority'],
    status: raw.status as ComplaintDetails['status'],
    photoPaths: Array.isArray(raw.photoPaths)
      ? raw.photoPaths.filter((item): item is string => typeof item === 'string')
      : [],
    resolutionNote: readString(raw.resolutionNote),
    resolvedAt: toIsoString(raw.resolvedAt),
    resolvedBy: readString(raw.resolvedBy),
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export async function readComplaint(pgId: string, complaintId: string): Promise<ComplaintDetails> {
  const snapshot = await db
    .collection('pgs')
    .doc(pgId)
    .collection('complaints')
    .doc(complaintId)
    .get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new FunctionError(
      'not-found',
      ERROR_CODES.REQUEST_FAILED,
      'This complaint no longer exists.',
    );
  }
  return complaintFromData(complaintId, data);
}

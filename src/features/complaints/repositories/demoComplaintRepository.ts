import { ERROR_CODES } from '@shared/constants/errors';
import type { ComplaintDetails } from '@shared/types/complaints';

import { AppError } from '@/lib/errors/app-error';
import { getDemoDb, newDemoId, updateDemoDb } from '@/lib/demo/store';
import type { DemoComplaint, DemoDb } from '@/lib/demo/types';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  ComplaintRepository,
  CreateComplaintCommand,
  UpdateComplaintStatusCommand,
} from './complaintRepository.interface';

function toComplaint(item: DemoComplaint): ComplaintDetails {
  return {
    id: item.id,
    pgId: item.pgId,
    tenantId: item.tenantId,
    tenantName: item.tenantName,
    floorId: item.floorId,
    floorNumber: item.floorNumber,
    roomId: item.roomId,
    roomNumber: item.roomNumber,
    category: item.category,
    title: item.title,
    description: item.description,
    priority: item.priority,
    status: item.status,
    photoPaths: item.photoPaths,
    resolutionNote: item.resolutionNote,
    resolvedAt: item.resolvedAt,
    resolvedBy: item.resolvedBy,
    createdBy: item.createdBy,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function isOpenStatus(status: string): boolean {
  return status === 'open' || status === 'in_progress';
}

export const demoComplaintRepository: ComplaintRepository = {
  async listComplaints(pgId, status) {
    const db = getDemoDb();
    let items = db.complaints.filter((item) => item.pgId === pgId);
    if (status && status !== 'all') {
      items = items.filter((item) => item.status === status);
    }
    return clone(
      items.map(toComplaint).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
    );
  },

  async listComplaintsForTenant(pgId, tenantId) {
    const db = getDemoDb();
    return clone(
      db.complaints
        .filter((item) => item.pgId === pgId && item.tenantId === tenantId)
        .map(toComplaint)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
    );
  },

  async createComplaint(input: CreateComplaintCommand) {
    return updateDemoDb((db: DemoDb) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const tenant = input.tenantId
        ? db.tenants.find((item) => item.pgId === input.pgId && item.id === input.tenantId)
        : undefined;
      const now = nowIso();
      const item: DemoComplaint = {
        id: newDemoId('complaint'),
        pgId: input.pgId,
        tenantId: input.tenantId,
        tenantName: tenant?.fullName ?? null,
        floorId: tenant?.currentAssignment?.floorId ?? input.floorId,
        floorNumber: tenant?.currentAssignment?.floorNumber ?? null,
        roomId: tenant?.currentAssignment?.roomId ?? input.roomId,
        roomNumber: tenant?.currentAssignment?.roomNumber ?? null,
        category: input.category,
        title: input.title,
        description: input.description,
        priority: input.priority,
        status: 'open',
        photoPaths: [],
        resolutionNote: null,
        resolvedAt: null,
        resolvedBy: null,
        createdBy: 'demo-owner',
        createdAt: now,
        updatedAt: now,
      };
      db.complaints.push(item);
      if (isOpenStatus(item.status)) {
        pg.counts.openComplaints += 1;
      }
      pg.updatedAt = now;
      return clone(toComplaint(item));
    });
  },

  async updateComplaintStatus(input: UpdateComplaintStatusCommand) {
    return updateDemoDb((db: DemoDb) => {
      const item = db.complaints.find(
        (entry) => entry.pgId === input.pgId && entry.id === input.complaintId,
      );
      if (!item) {
        throw new AppError(ERROR_CODES.REQUEST_FAILED, 'This complaint no longer exists.');
      }
      const pg = db.pgs.find((entry) => entry.id === input.pgId);
      const wasOpen = isOpenStatus(item.status);
      const now = nowIso();
      item.status = input.status;
      item.resolutionNote = input.resolutionNote;
      item.updatedAt = now;
      if (input.status === 'resolved' || input.status === 'closed') {
        item.resolvedAt = now;
        item.resolvedBy = 'demo-owner';
      } else {
        item.resolvedAt = null;
        item.resolvedBy = null;
      }
      const isOpen = isOpenStatus(item.status);
      if (pg) {
        if (wasOpen && !isOpen)
          pg.counts.openComplaints = Math.max(0, pg.counts.openComplaints - 1);
        if (!wasOpen && isOpen) pg.counts.openComplaints += 1;
        pg.updatedAt = now;
      }
      return clone(toComplaint(item));
    });
  },
};

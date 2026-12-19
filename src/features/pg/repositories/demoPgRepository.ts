import { DEFAULT_PG_SETTINGS_INPUT } from '@shared/schemas/pg';
import { ERROR_CODES } from '@shared/constants/errors';
import type { PgDetails, PgSummary } from '@shared/types/pg';
import { floorIdFor, floorLabel } from '@shared/utils/pg';

import { AppError } from '@/lib/errors/app-error';
import { DEMO_LOGINS } from '@/lib/demo/mode';
import { getDemoDb, updateDemoDb } from '@/lib/demo/store';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  CreatePgCommand,
  PgRepository,
  UpdateFloorCountCommand,
  UpdatePgCommand,
  UpdatePgSettingsCommand,
} from './pgRepository.interface';

function toSummary(pg: PgDetails): PgSummary {
  return {
    id: pg.id,
    name: pg.name,
    ownerId: pg.ownerId,
    ownerName: pg.ownerName,
    ownerEmail: pg.ownerEmail,
    status: pg.status,
    floorCount: pg.floorCount,
    createdAt: pg.createdAt,
  };
}

function findPg(pgId: string): PgDetails {
  const pg = getDemoDb().pgs.find((item) => item.id === pgId);
  if (!pg) {
    throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
  }
  return pg;
}

export const demoPgRepository: PgRepository = {
  async listByIds(ids) {
    const unique = new Set(ids);
    return clone(updateDemoDb((db) => db.pgs.filter((pg) => unique.has(pg.id)).map(toSummary)));
  },

  async getById(pgId) {
    return clone(findPg(pgId));
  },

  async createPg(input: CreatePgCommand) {
    return updateDemoDb((db) => {
      const now = nowIso();
      const owner = db.users.find((user) => user.uid === DEMO_LOGINS.owner.uid) ?? db.users[1];
      if (!owner) {
        throw new AppError(ERROR_CODES.PROFILE_NOT_FOUND, 'The demo owner is missing.');
      }
      const pgId = `pg-demo-${Date.now().toString(36)}`;
      const pg: PgDetails = {
        id: pgId,
        name: input.name,
        ownerId: owner.uid,
        ownerName: owner.displayName,
        ownerEmail: owner.email,
        status: 'active',
        floorCount: input.floorCount,
        createdAt: now,
        address: {
          line1: input.address.line1,
          line2: input.address.line2.trim() === '' ? null : input.address.line2,
          city: input.address.city,
          state: input.address.state,
          pincode: input.address.pincode,
          country: input.address.country,
        },
        contactNumber: input.contactNumber,
        settings: {
          ...DEFAULT_PG_SETTINGS_INPUT,
          reminderDaysBefore: [...DEFAULT_PG_SETTINGS_INPUT.reminderDaysBefore],
          currency: 'INR',
        },
        counts: {
          totalFloors: input.floorCount,
          totalRooms: 0,
          totalBeds: 0,
          occupiedBeds: 0,
          vacantBeds: 0,
          activeTenants: 0,
          tenantsWithDues: 0,
          outstandingRentPaise: 0,
          openComplaints: 0,
        },
        updatedAt: now,
      };
      db.pgs.push(pg);
      for (let floorNumber = 0; floorNumber < input.floorCount; floorNumber += 1) {
        db.floors.push({
          id: floorIdFor(floorNumber),
          pgId,
          floorNumber,
          label: floorLabel(floorNumber),
          roomCount: 0,
          bedCount: 0,
          occupiedBeds: 0,
          vacantBeds: 0,
        });
      }
      owner.pgIds = Array.from(new Set([...owner.pgIds, pgId]));
      return { pg: clone(pg) };
    });
  },

  async updatePg(input: UpdatePgCommand) {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      pg.name = input.name;
      pg.contactNumber = input.contactNumber;
      pg.address = {
        line1: input.address.line1,
        line2: input.address.line2.trim() === '' ? null : input.address.line2,
        city: input.address.city,
        state: input.address.state,
        pincode: input.address.pincode,
        country: input.address.country,
      };
      pg.updatedAt = nowIso();
      return { pg: clone(pg) };
    });
  },

  async updateFloorCount(input: UpdateFloorCountCommand) {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      const currentFloors = db.floors.filter((floor) => floor.pgId === input.pgId);
      if (input.floorCount < pg.floorCount) {
        const removed = currentFloors.filter((floor) => floor.floorNumber >= input.floorCount);
        if (removed.some((floor) => floor.roomCount > 0)) {
          throw new AppError(
            ERROR_CODES.FLOOR_HAS_ROOMS,
            'Remove the rooms on this floor before reducing the floor count.',
          );
        }
        const removedIds = new Set(removed.map((floor) => floor.id));
        db.floors = db.floors.filter((floor) => !removedIds.has(floor.id));
      } else {
        for (let floorNumber = pg.floorCount; floorNumber < input.floorCount; floorNumber += 1) {
          db.floors.push({
            id: floorIdFor(floorNumber),
            pgId: pg.id,
            floorNumber,
            label: floorLabel(floorNumber),
            roomCount: 0,
            bedCount: 0,
            occupiedBeds: 0,
            vacantBeds: 0,
          });
        }
      }
      pg.floorCount = input.floorCount;
      pg.counts.totalFloors = input.floorCount;
      pg.updatedAt = nowIso();
      return { pg: clone(pg) };
    });
  },

  async updatePgSettings(input: UpdatePgSettingsCommand) {
    return updateDemoDb((db) => {
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!pg) {
        throw new AppError(ERROR_CODES.PG_NOT_FOUND, 'This PG no longer exists.');
      }
      pg.settings = {
        ...input.settings,
        currency: 'INR',
        reminderDaysBefore: [...input.settings.reminderDaysBefore],
      };
      pg.updatedAt = nowIso();
      return { pg: clone(pg) };
    });
  },
};

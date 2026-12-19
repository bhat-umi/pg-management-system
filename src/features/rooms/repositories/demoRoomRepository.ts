import { ERROR_CODES } from '@shared/constants/errors';
import type { BedDetails, RoomDetails } from '@shared/types/pg';
import { bedIdFor, bedLabel, normalizeRoomNumberKey, roomNumberUniqueKey } from '@shared/utils/pg';

import { AppError } from '@/lib/errors/app-error';
import { newDemoId, updateDemoDb } from '@/lib/demo/store';
import { clone, nowIso } from '@/lib/demo/utils';

import type {
  CreateRoomCommand,
  DeleteRoomCommand,
  RoomRepository,
  UpdateRoomCommand,
} from './roomRepository.interface';

function addBeds(
  beds: BedDetails[],
  pgId: string,
  floorId: string,
  floorNumber: number,
  roomId: string,
  roomNumber: string,
  fromPosition: number,
  toPosition: number,
): void {
  for (let position = fromPosition; position <= toPosition; position += 1) {
    beds.push({
      id: bedIdFor(roomId, position),
      pgId,
      floorId,
      floorNumber,
      roomId,
      roomNumber,
      position,
      label: bedLabel(position),
      status: 'vacant',
      currentTenantId: null,
      currentTenantName: null,
    });
  }
}

export const demoRoomRepository: RoomRepository = {
  async listFloors(pgId) {
    return updateDemoDb((db) =>
      clone(
        db.floors
          .filter((floor) => floor.pgId === pgId)
          .sort((left, right) => left.floorNumber - right.floorNumber),
      ),
    );
  },

  async listRoomsByFloor(pgId, floorId) {
    return updateDemoDb((db) =>
      clone(db.rooms.filter((room) => room.pgId === pgId && room.floorId === floorId)),
    );
  },

  async listBedsByFloor(pgId, floorId) {
    return updateDemoDb((db) =>
      clone(db.beds.filter((bed) => bed.pgId === pgId && bed.floorId === floorId)),
    );
  },

  async listVacantBeds(pgId) {
    return updateDemoDb((db) =>
      clone(
        db.beds
          .filter((bed) => bed.pgId === pgId && bed.status === 'vacant')
          .sort(
            (left, right) =>
              left.roomNumber.localeCompare(right.roomNumber, undefined, { numeric: true }) ||
              left.position - right.position,
          ),
      ),
    );
  },

  async createRoom(input: CreateRoomCommand) {
    return updateDemoDb((db) => {
      const floor = db.floors.find((item) => item.pgId === input.pgId && item.id === input.floorId);
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!floor || !pg) {
        throw new AppError(ERROR_CODES.FLOOR_NOT_FOUND, 'The selected floor no longer exists.');
      }
      const normalized = normalizeRoomNumberKey(input.roomNumber);
      if (
        db.rooms.some(
          (room) => room.pgId === input.pgId && room.roomNumberNormalized === normalized,
        )
      ) {
        throw new AppError(
          ERROR_CODES.ROOM_NUMBER_IN_USE,
          'Another room already uses this number.',
        );
      }
      const now = nowIso();
      const roomId = newDemoId('room');
      const room: RoomDetails = {
        id: roomId,
        pgId: input.pgId,
        floorId: input.floorId,
        floorNumber: floor.floorNumber,
        roomNumber: input.roomNumber,
        roomNumberNormalized: normalized,
        roomType: input.roomType,
        rentPerBedPaise: input.rentPerBedPaise,
        bedCount: input.roomType,
        occupiedBeds: 0,
        vacantBeds: input.roomType,
        createdAt: now,
        updatedAt: now,
      };
      db.rooms.push(room);
      addBeds(
        db.beds,
        input.pgId,
        input.floorId,
        floor.floorNumber,
        roomId,
        input.roomNumber,
        1,
        input.roomType,
      );
      floor.roomCount += 1;
      floor.bedCount += input.roomType;
      floor.vacantBeds += input.roomType;
      pg.counts.totalRooms += 1;
      pg.counts.totalBeds += input.roomType;
      pg.counts.vacantBeds += input.roomType;
      pg.updatedAt = now;
      return { room: clone(room) };
    });
  },

  async updateRoom(input: UpdateRoomCommand) {
    return updateDemoDb((db) => {
      const room = db.rooms.find((item) => item.pgId === input.pgId && item.id === input.roomId);
      const pg = db.pgs.find((item) => item.id === input.pgId);
      const floor = db.floors.find((item) => item.pgId === input.pgId && item.id === room?.floorId);
      if (!room || !floor || !pg) {
        throw new AppError(ERROR_CODES.ROOM_NOT_FOUND, 'This room no longer exists.');
      }
      const normalized = normalizeRoomNumberKey(input.roomNumber);
      if (
        db.rooms.some(
          (item) =>
            item.pgId === input.pgId &&
            item.id !== input.roomId &&
            roomNumberUniqueKey(item.roomNumberNormalized) === roomNumberUniqueKey(normalized),
        )
      ) {
        throw new AppError(
          ERROR_CODES.ROOM_NUMBER_IN_USE,
          'Another room already uses this number.',
        );
      }
      if (input.roomType < room.occupiedBeds) {
        throw new AppError(
          ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
          'Move or check out the tenants on the occupied beds first.',
        );
      }
      const delta = input.roomType - room.bedCount;
      if (delta > 0) {
        addBeds(
          db.beds,
          input.pgId,
          room.floorId,
          room.floorNumber,
          room.id,
          input.roomNumber,
          room.bedCount + 1,
          input.roomType,
        );
      } else if (delta < 0) {
        const removable = db.beds
          .filter((bed) => bed.roomId === room.id && bed.status === 'vacant')
          .sort((left, right) => right.position - left.position)
          .slice(0, -delta);
        const removeIds = new Set(removable.map((bed) => bed.id));
        db.beds = db.beds.filter((bed) => !removeIds.has(bed.id));
      }
      for (const bed of db.beds.filter((item) => item.roomId === room.id)) {
        bed.roomNumber = input.roomNumber;
      }
      const now = nowIso();
      room.roomNumber = input.roomNumber;
      room.roomNumberNormalized = normalized;
      room.roomType = input.roomType;
      room.bedCount = input.roomType;
      room.rentPerBedPaise = input.rentPerBedPaise;
      room.vacantBeds = input.roomType - room.occupiedBeds;
      room.updatedAt = now;
      floor.bedCount += delta;
      floor.vacantBeds += delta;
      pg.counts.totalBeds += delta;
      pg.counts.vacantBeds += delta;
      pg.updatedAt = now;
      return { room: clone(room) };
    });
  },

  async deleteRoom(input: DeleteRoomCommand) {
    return updateDemoDb((db) => {
      const room = db.rooms.find((item) => item.pgId === input.pgId && item.id === input.roomId);
      const floor = db.floors.find((item) => item.pgId === input.pgId && item.id === room?.floorId);
      const pg = db.pgs.find((item) => item.id === input.pgId);
      if (!room || !floor || !pg) {
        throw new AppError(ERROR_CODES.ROOM_NOT_FOUND, 'This room no longer exists.');
      }
      if (room.occupiedBeds > 0) {
        throw new AppError(
          ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
          'Move or check out the tenants on the occupied beds first.',
        );
      }
      db.rooms = db.rooms.filter((item) => item.id !== input.roomId);
      db.beds = db.beds.filter((bed) => bed.roomId !== input.roomId);
      floor.roomCount -= 1;
      floor.bedCount -= room.bedCount;
      floor.vacantBeds -= room.bedCount;
      pg.counts.totalRooms -= 1;
      pg.counts.totalBeds -= room.bedCount;
      pg.counts.vacantBeds -= room.bedCount;
      pg.updatedAt = nowIso();
      return { roomId: input.roomId };
    });
  },
};

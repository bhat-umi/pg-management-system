import {
  collection,
  getDocs,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';

import type {
  BedDetails,
  CreateRoomResult,
  DeleteRoomResult,
  FloorDetails,
  RoomDetails,
  UpdateRoomResult,
} from '@shared/types/pg';
import { floorLabel } from '@shared/utils/pg';

import { normalizeError } from '@/lib/errors/normalizeError';
import { callFunction } from '@/lib/firebase/callable';
import { getFirebaseDb } from '@/lib/firebase/firestore';

import type {
  CreateRoomCommand,
  DeleteRoomCommand,
  RoomRepository,
  UpdateRoomCommand,
} from './roomRepository.interface';

function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function mapFloor(id: string, data: DocumentData): FloorDetails | null {
  if (typeof data.pgId !== 'string' || typeof data.floorNumber !== 'number') {
    return null;
  }

  return {
    id,
    pgId: data.pgId,
    floorNumber: data.floorNumber,
    label:
      typeof data.label === 'string' && data.label !== ''
        ? data.label
        : floorLabel(data.floorNumber),
    roomCount: readNumber(data.roomCount),
    bedCount: readNumber(data.bedCount),
    occupiedBeds: readNumber(data.occupiedBeds),
    vacantBeds: readNumber(data.vacantBeds),
  };
}

function mapRoom(id: string, data: DocumentData): RoomDetails | null {
  if (
    typeof data.pgId !== 'string' ||
    typeof data.floorId !== 'string' ||
    typeof data.roomNumber !== 'string' ||
    typeof data.roomType !== 'number'
  ) {
    return null;
  }

  return {
    id,
    pgId: data.pgId,
    floorId: data.floorId,
    floorNumber: readNumber(data.floorNumber),
    roomNumber: data.roomNumber,
    roomNumberNormalized:
      typeof data.roomNumberNormalized === 'string' ? data.roomNumberNormalized : '',
    roomType: data.roomType,
    rentPerBedPaise: readNumber(data.rentPerBedPaise),
    bedCount: readNumber(data.bedCount, data.roomType),
    occupiedBeds: readNumber(data.occupiedBeds),
    vacantBeds: readNumber(data.vacantBeds, data.roomType),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapBed(id: string, data: DocumentData): BedDetails | null {
  if (
    typeof data.pgId !== 'string' ||
    typeof data.floorId !== 'string' ||
    typeof data.roomId !== 'string' ||
    typeof data.roomNumber !== 'string' ||
    typeof data.position !== 'number'
  ) {
    return null;
  }

  return {
    id,
    pgId: data.pgId,
    floorId: data.floorId,
    floorNumber: readNumber(data.floorNumber),
    roomId: data.roomId,
    roomNumber: data.roomNumber,
    position: data.position,
    label:
      typeof data.label === 'string' && data.label !== '' ? data.label : `Bed ${data.position}`,
    status: data.status === 'occupied' ? 'occupied' : 'vacant',
    currentTenantId: typeof data.currentTenantId === 'string' ? data.currentTenantId : null,
    currentTenantName: typeof data.currentTenantName === 'string' ? data.currentTenantName : null,
  };
}

export const firebaseRoomRepository: RoomRepository = {
  async listFloors(pgId) {
    try {
      const snapshot = await getDocs(
        query(collection(getFirebaseDb(), 'pgs', pgId, 'floors'), orderBy('floorNumber', 'asc')),
      );

      return snapshot.docs
        .map((item) => mapFloor(item.id, item.data()))
        .filter((floor): floor is FloorDetails => floor !== null);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listRoomsByFloor(pgId, floorId) {
    try {
      const snapshot = await getDocs(
        query(
          collection(getFirebaseDb(), 'pgs', pgId, 'rooms'),
          where('floorId', '==', floorId),
          orderBy('roomNumber', 'asc'),
        ),
      );

      return snapshot.docs
        .map((item) => mapRoom(item.id, item.data()))
        .filter((room): room is RoomDetails => room !== null && room.floorId === floorId);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listBedsByFloor(pgId, floorId) {
    try {
      const snapshot = await getDocs(
        query(collection(getFirebaseDb(), 'pgs', pgId, 'beds'), where('floorId', '==', floorId)),
      );

      return snapshot.docs
        .map((item) => mapBed(item.id, item.data()))
        .filter((bed): bed is BedDetails => bed !== null && bed.floorId === floorId);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async listVacantBeds(pgId) {
    try {
      const snapshot = await getDocs(
        query(collection(getFirebaseDb(), 'pgs', pgId, 'beds'), where('status', '==', 'vacant')),
      );

      return snapshot.docs
        .map((item) => mapBed(item.id, item.data()))
        .filter((bed): bed is BedDetails => bed !== null);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async createRoom(input: CreateRoomCommand) {
    try {
      return await callFunction<CreateRoomCommand, CreateRoomResult>('createRoom', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async updateRoom(input: UpdateRoomCommand) {
    try {
      return await callFunction<UpdateRoomCommand, UpdateRoomResult>('updateRoom', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async deleteRoom(input: DeleteRoomCommand) {
    try {
      return await callFunction<DeleteRoomCommand, DeleteRoomResult>('deleteRoom', input);
    } catch (error) {
      throw normalizeError(error);
    }
  },
};

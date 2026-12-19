import { Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import type { RoomDetails } from '../../../../shared/types/pg';

import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';

function toIsoString(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function roomFromData(roomId: string, data: Record<string, unknown>): RoomDetails {
  return {
    id: roomId,
    pgId: typeof data.pgId === 'string' ? data.pgId : '',
    floorId: typeof data.floorId === 'string' ? data.floorId : '',
    floorNumber: readNumber(data.floorNumber),
    roomNumber: typeof data.roomNumber === 'string' ? data.roomNumber : '',
    roomNumberNormalized:
      typeof data.roomNumberNormalized === 'string' ? data.roomNumberNormalized : '',
    roomType: readNumber(data.roomType, 1),
    rentPerBedPaise: readNumber(data.rentPerBedPaise),
    bedCount: readNumber(data.bedCount, 1),
    occupiedBeds: readNumber(data.occupiedBeds),
    vacantBeds: readNumber(data.vacantBeds),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export async function readRoom(pgId: string, roomId: string): Promise<RoomDetails> {
  const snapshot = await db.collection('pgs').doc(pgId).collection('rooms').doc(roomId).get();
  const data: Record<string, unknown> | undefined = snapshot.data();

  if (!snapshot.exists || !data) {
    throw new FunctionError('not-found', ERROR_CODES.ROOM_NOT_FOUND, 'This room no longer exists.');
  }

  return roomFromData(roomId, data);
}

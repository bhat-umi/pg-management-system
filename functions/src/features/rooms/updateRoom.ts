import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateRoomCallableSchema } from '../../../../shared/schemas/pg';
import type { UpdateRoomResult } from '../../../../shared/types/pg';
import {
  bedIdFor,
  bedLabel,
  normalizeRoomNumberDisplay,
  normalizeRoomNumberKey,
  roomNumberUniqueKey,
} from '../../../../shared/utils/pg';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readRoom } from './helpers';

interface BedState {
  position: number;
  snapshot: DocumentSnapshot;
  data: Record<string, unknown> | undefined;
}

export const updateRoom = defineCallable<unknown, UpdateRoomResult>(
  'updateRoom',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updateRoomCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const roomRef = pgRef.collection('rooms').doc(input.roomId);

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);

      const roomSnapshot = await transaction.get(roomRef);
      const roomData: Record<string, unknown> | undefined = roomSnapshot.data();

      if (!roomSnapshot.exists || !roomData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.ROOM_NOT_FOUND,
          'This room no longer exists.',
        );
      }

      const floorId = typeof roomData.floorId === 'string' ? roomData.floorId : '';
      const floorRef = pgRef.collection('floors').doc(floorId);
      const floorSnapshot = floorId === '' ? null : await transaction.get(floorRef);
      const floorData: Record<string, unknown> | undefined = floorSnapshot?.data();

      if (!floorSnapshot?.exists || !floorData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.FLOOR_NOT_FOUND,
          'The selected floor no longer exists.',
        );
      }

      const oldDisplay = typeof roomData.roomNumber === 'string' ? roomData.roomNumber : 'Room';
      const oldNormalized =
        typeof roomData.roomNumberNormalized === 'string' && roomData.roomNumberNormalized !== ''
          ? roomData.roomNumberNormalized
          : normalizeRoomNumberKey(oldDisplay);
      const newDisplay = normalizeRoomNumberDisplay(input.roomNumber);
      const newNormalized = normalizeRoomNumberKey(input.roomNumber);
      const oldUniqueKey = roomNumberUniqueKey(oldNormalized);
      const newUniqueKey = roomNumberUniqueKey(newNormalized);
      const oldUniqueRef = pgRef.collection('uniqueKeys').doc(oldUniqueKey);
      const newUniqueRef =
        newUniqueKey === oldUniqueKey
          ? oldUniqueRef
          : pgRef.collection('uniqueKeys').doc(newUniqueKey);
      const oldUniqueSnapshot = await transaction.get(oldUniqueRef);
      const newUniqueSnapshot =
        newUniqueKey === oldUniqueKey ? oldUniqueSnapshot : await transaction.get(newUniqueRef);

      if (newUniqueKey !== oldUniqueKey && newUniqueSnapshot.exists) {
        const newUniqueData: Record<string, unknown> | undefined = newUniqueSnapshot.data();
        if (newUniqueData?.targetId !== input.roomId) {
          throw new FunctionError(
            'already-exists',
            ERROR_CODES.ROOM_NUMBER_IN_USE,
            'Another room already uses this number.',
            { roomNumber: 'Another room already uses this number.' },
          );
        }
      }

      const previousBedCount =
        typeof roomData.bedCount === 'number' && Number.isInteger(roomData.bedCount)
          ? roomData.bedCount
          : input.roomType;
      const occupiedBeds =
        typeof roomData.occupiedBeds === 'number' && Number.isFinite(roomData.occupiedBeds)
          ? roomData.occupiedBeds
          : 0;
      const nextBedCount = input.roomType;
      const floorNumber =
        typeof floorData.floorNumber === 'number'
          ? floorData.floorNumber
          : typeof roomData.floorNumber === 'number'
            ? roomData.floorNumber
            : 0;

      // Read every existing bed before any write. The transaction needs all
      // reads first, and occupancy checks depend on these snapshots.
      const beds: BedState[] = [];
      for (let position = 1; position <= previousBedCount; position += 1) {
        const bedRef = pgRef.collection('beds').doc(bedIdFor(input.roomId, position));
        const bedSnapshot = await transaction.get(bedRef);
        const bedData: Record<string, unknown> | undefined = bedSnapshot.data();
        beds.push({ position, snapshot: bedSnapshot, data: bedData });

        if (
          position > nextBedCount &&
          bedSnapshot.exists &&
          (bedData?.status === 'occupied' || bedData?.currentTenantId !== null)
        ) {
          throw new FunctionError(
            'failed-precondition',
            ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
            'Move or check out the tenants on the occupied beds first.',
            { roomType: 'Move or check out the tenants on the occupied beds first.' },
          );
        }
      }

      if (occupiedBeds > nextBedCount) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
          'Move or check out the tenants on the occupied beds first.',
          { roomType: 'Move or check out the tenants on the occupied beds first.' },
        );
      }

      const now = FieldValue.serverTimestamp();
      const delta = nextBedCount - previousBedCount;
      const roomNumberChanged = oldDisplay !== newDisplay;

      for (const bed of beds) {
        if (bed.position > nextBedCount) {
          if (bed.snapshot.exists) {
            transaction.delete(bed.snapshot.ref);
          }
          continue;
        }

        if (roomNumberChanged && bed.snapshot.exists) {
          transaction.update(bed.snapshot.ref, {
            roomNumber: newDisplay,
            updatedAt: now,
          });
        }
      }

      if (delta > 0) {
        for (let position = previousBedCount + 1; position <= nextBedCount; position += 1) {
          const bedId = bedIdFor(input.roomId, position);
          transaction.create(pgRef.collection('beds').doc(bedId), {
            id: bedId,
            pgId: input.pgId,
            floorId,
            floorNumber,
            roomId: input.roomId,
            roomNumber: newDisplay,
            position,
            label: bedLabel(position),
            status: 'vacant',
            currentTenantId: null,
            currentTenantName: null,
            occupiedAt: null,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      transaction.update(roomRef, {
        roomNumber: newDisplay,
        roomNumberNormalized: newNormalized,
        roomType: input.roomType,
        rentPerBedPaise: input.rentPerBedPaise,
        bedCount: nextBedCount,
        vacantBeds: Math.max(0, nextBedCount - occupiedBeds),
        updatedAt: now,
      });

      if (delta !== 0) {
        transaction.update(floorRef, {
          bedCount: FieldValue.increment(delta),
          vacantBeds: FieldValue.increment(delta),
          updatedAt: now,
        });
      }

      transaction.update(pgRef, {
        ...(delta !== 0
          ? {
              'counts.totalBeds': FieldValue.increment(delta),
              'counts.vacantBeds': FieldValue.increment(delta),
            }
          : {}),
        updatedAt: now,
      });

      if (newUniqueKey !== oldUniqueKey) {
        const oldData: Record<string, unknown> | undefined = oldUniqueSnapshot.data();
        if (oldUniqueSnapshot.exists && oldData?.targetId === input.roomId) {
          transaction.delete(oldUniqueRef);
        }

        if (newUniqueSnapshot.exists) {
          transaction.update(newUniqueRef, {
            value: newNormalized,
          });
        } else {
          transaction.create(newUniqueRef, {
            pgId: input.pgId,
            kind: 'room_number',
            value: newNormalized,
            targetId: input.roomId,
            createdAt: now,
          });
        }
      }

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'room.update',
          targetType: 'room',
          targetId: input.roomId,
          pgId: input.pgId,
          summary: `Updated room ${newDisplay}.`,
          metadata: {
            floorId,
            roomType: input.roomType,
            rentPerBedPaise: input.rentPerBedPaise,
          },
        }),
      );
    });

    return { room: await readRoom(input.pgId, input.roomId) };
  },
);

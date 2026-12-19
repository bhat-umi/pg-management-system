import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { deleteRoomCallableSchema } from '../../../../shared/schemas/pg';
import type { DeleteRoomResult } from '../../../../shared/types/pg';
import { bedIdFor, normalizeRoomNumberKey, roomNumberUniqueKey } from '../../../../shared/utils/pg';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

export const deleteRoom = defineCallable<unknown, DeleteRoomResult>(
  'deleteRoom',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(deleteRoomCallableSchema, request.data);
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

      if (!floorSnapshot?.exists) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.FLOOR_NOT_FOUND,
          'The selected floor no longer exists.',
        );
      }

      const bedCount =
        typeof roomData.bedCount === 'number' && Number.isInteger(roomData.bedCount)
          ? roomData.bedCount
          : typeof roomData.roomType === 'number' && Number.isInteger(roomData.roomType)
            ? roomData.roomType
            : 1;
      const occupiedBeds =
        typeof roomData.occupiedBeds === 'number' && Number.isFinite(roomData.occupiedBeds)
          ? roomData.occupiedBeds
          : 0;

      const bedSnapshots: DocumentSnapshot[] = [];
      for (let position = 1; position <= bedCount; position += 1) {
        const bedRef = pgRef.collection('beds').doc(bedIdFor(input.roomId, position));
        const bedSnapshot = await transaction.get(bedRef);
        const bedData: Record<string, unknown> | undefined = bedSnapshot.data();
        bedSnapshots.push(bedSnapshot);

        if (
          occupiedBeds > 0 ||
          (bedSnapshot.exists &&
            (bedData?.status === 'occupied' || bedData?.currentTenantId !== null))
        ) {
          throw new FunctionError(
            'failed-precondition',
            ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
            'Move or check out the tenants on the occupied beds first.',
          );
        }
      }

      if (occupiedBeds > 0) {
        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.ROOM_HAS_OCCUPIED_BEDS,
          'Move or check out the tenants on the occupied beds first.',
        );
      }

      const displayRoomNumber =
        typeof roomData.roomNumber === 'string' ? roomData.roomNumber : 'Room';
      const normalizedRoomNumber =
        typeof roomData.roomNumberNormalized === 'string' && roomData.roomNumberNormalized !== ''
          ? roomData.roomNumberNormalized
          : normalizeRoomNumberKey(displayRoomNumber);
      const uniqueRef = pgRef
        .collection('uniqueKeys')
        .doc(roomNumberUniqueKey(normalizedRoomNumber));
      const uniqueSnapshot = await transaction.get(uniqueRef);
      const uniqueData: Record<string, unknown> | undefined = uniqueSnapshot.data();

      const now = FieldValue.serverTimestamp();

      for (const bedSnapshot of bedSnapshots) {
        if (bedSnapshot.exists) {
          transaction.delete(bedSnapshot.ref);
        }
      }

      transaction.delete(roomRef);

      if (uniqueSnapshot.exists && uniqueData?.targetId === input.roomId) {
        transaction.delete(uniqueRef);
      }

      transaction.update(floorRef, {
        roomCount: FieldValue.increment(-1),
        bedCount: FieldValue.increment(-bedCount),
        vacantBeds: FieldValue.increment(-bedCount),
        updatedAt: now,
      });

      transaction.update(pgRef, {
        'counts.totalRooms': FieldValue.increment(-1),
        'counts.totalBeds': FieldValue.increment(-bedCount),
        'counts.vacantBeds': FieldValue.increment(-bedCount),
        updatedAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'room.delete',
          targetType: 'room',
          targetId: input.roomId,
          pgId: input.pgId,
          summary: `Deleted room ${displayRoomNumber}.`,
          metadata: { floorId, bedCount },
        }),
      );
    });

    return { roomId: input.roomId };
  },
);

import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { createRoomCallableSchema } from '../../../../shared/schemas/pg';
import type { CreateRoomResult } from '../../../../shared/types/pg';
import {
  bedIdFor,
  bedLabel,
  floorIdFor,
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

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const createRoom = defineCallable<unknown, CreateRoomResult>(
  'createRoom',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(createRoomCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const roomRef = pgRef.collection('rooms').doc();
    const roomId = roomRef.id;
    const idempotencyRef = db
      .collection('idempotencyKeys')
      .doc(`${actor.uid}_createRoom_${input.idempotencyKey}`);

    let replayRoomId: string | null = null;

    await db.runTransaction(async (transaction) => {
      const pgData = await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const idempotencySnapshot = await transaction.get(idempotencyRef);

      if (idempotencySnapshot.exists) {
        const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
        if (
          previous?.status === 'completed' &&
          typeof previous.resultRef === 'string' &&
          previous.resultRef !== ''
        ) {
          replayRoomId = previous.resultRef;
          return;
        }

        throw new FunctionError(
          'failed-precondition',
          ERROR_CODES.REQUEST_FAILED,
          'This request was already used. Try again with a new request.',
        );
      }

      const floorRef = pgRef.collection('floors').doc(input.floorId);
      const floorSnapshot = await transaction.get(floorRef);
      const floorData: Record<string, unknown> | undefined = floorSnapshot.data();
      const floorNumber = typeof floorData?.floorNumber === 'number' ? floorData.floorNumber : -1;
      const floorCount =
        typeof pgData.floorCount === 'number' && Number.isInteger(pgData.floorCount)
          ? pgData.floorCount
          : 1;

      if (
        !floorSnapshot.exists ||
        !floorData ||
        floorNumber < 0 ||
        floorNumber >= floorCount ||
        floorIdFor(floorNumber) !== input.floorId
      ) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.FLOOR_NOT_FOUND,
          'The selected floor no longer exists.',
        );
      }

      const displayRoomNumber = normalizeRoomNumberDisplay(input.roomNumber);
      const normalizedRoomNumber = normalizeRoomNumberKey(input.roomNumber);
      const uniqueRef = pgRef
        .collection('uniqueKeys')
        .doc(roomNumberUniqueKey(normalizedRoomNumber));
      const uniqueSnapshot = await transaction.get(uniqueRef);

      if (uniqueSnapshot.exists) {
        throw new FunctionError(
          'already-exists',
          ERROR_CODES.ROOM_NUMBER_IN_USE,
          'Another room already uses this number.',
          { roomNumber: 'Another room already uses this number.' },
        );
      }

      const now = FieldValue.serverTimestamp();

      transaction.create(roomRef, {
        id: roomId,
        pgId: input.pgId,
        floorId: input.floorId,
        floorNumber,
        roomNumber: displayRoomNumber,
        roomNumberNormalized: normalizedRoomNumber,
        roomType: input.roomType,
        rentPerBedPaise: input.rentPerBedPaise,
        bedCount: input.roomType,
        occupiedBeds: 0,
        vacantBeds: input.roomType,
        createdAt: now,
        updatedAt: now,
        createdBy: actor.uid,
      });

      for (let position = 1; position <= input.roomType; position += 1) {
        const bedId = bedIdFor(roomId, position);
        transaction.create(pgRef.collection('beds').doc(bedId), {
          id: bedId,
          pgId: input.pgId,
          floorId: input.floorId,
          floorNumber,
          roomId,
          roomNumber: displayRoomNumber,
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

      transaction.update(floorRef, {
        roomCount: FieldValue.increment(1),
        bedCount: FieldValue.increment(input.roomType),
        vacantBeds: FieldValue.increment(input.roomType),
        updatedAt: now,
      });

      transaction.update(pgRef, {
        'counts.totalRooms': FieldValue.increment(1),
        'counts.totalBeds': FieldValue.increment(input.roomType),
        'counts.vacantBeds': FieldValue.increment(input.roomType),
        updatedAt: now,
      });

      transaction.create(uniqueRef, {
        pgId: input.pgId,
        kind: 'room_number',
        value: normalizedRoomNumber,
        targetId: roomId,
        createdAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'room.create',
          targetType: 'room',
          targetId: roomId,
          pgId: input.pgId,
          summary: `Created room ${displayRoomNumber}.`,
          metadata: {
            floorId: input.floorId,
            roomType: input.roomType,
            rentPerBedPaise: input.rentPerBedPaise,
          },
        }),
      );

      transaction.create(idempotencyRef, {
        uid: actor.uid,
        operation: 'createRoom',
        clientKey: input.idempotencyKey,
        status: 'completed',
        resultRef: roomId,
        resultSummary: { pgId: input.pgId, roomId },
        createdAt: now,
        expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
      });
    });

    const room = await readRoom(input.pgId, replayRoomId ?? roomId);
    return { room };
  },
);

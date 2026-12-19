import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateFloorCountCallableSchema } from '../../../../shared/schemas/pg';
import type { UpdateFloorCountResult } from '../../../../shared/types/pg';
import { floorIdFor, floorLabel } from '../../../../shared/utils/pg';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { readOwnedPgForUpdate, readPgDetails } from './helpers';

export const updateFloorCount = defineCallable<unknown, UpdateFloorCountResult>(
  'updateFloorCount',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updateFloorCountCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);

    await db.runTransaction(async (transaction) => {
      const pgData = await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const currentFloorCount =
        typeof pgData.floorCount === 'number' && Number.isInteger(pgData.floorCount)
          ? pgData.floorCount
          : 1;
      const nextFloorCount = input.floorCount;

      if (nextFloorCount === currentFloorCount) {
        return;
      }

      const removedFloors: { floorNumber: number; roomCount: number }[] = [];

      if (nextFloorCount < currentFloorCount) {
        for (let floorNumber = nextFloorCount; floorNumber < currentFloorCount; floorNumber += 1) {
          const floorRef = pgRef.collection('floors').doc(floorIdFor(floorNumber));
          const floorSnapshot = await transaction.get(floorRef);
          const floorData: Record<string, unknown> | undefined = floorSnapshot.data();
          const roomCount = typeof floorData?.roomCount === 'number' ? floorData.roomCount : 0;

          if (roomCount > 0) {
            throw new FunctionError(
              'failed-precondition',
              ERROR_CODES.FLOOR_HAS_ROOMS,
              'Remove the rooms on this floor before reducing the floor count.',
            );
          }

          if (floorSnapshot.exists) {
            removedFloors.push({ floorNumber, roomCount });
          }
        }
      }

      const now = FieldValue.serverTimestamp();

      if (nextFloorCount > currentFloorCount) {
        for (let floorNumber = currentFloorCount; floorNumber < nextFloorCount; floorNumber += 1) {
          const floorId = floorIdFor(floorNumber);
          transaction.create(pgRef.collection('floors').doc(floorId), {
            id: floorId,
            pgId: input.pgId,
            floorNumber,
            label: floorLabel(floorNumber),
            roomCount: 0,
            bedCount: 0,
            occupiedBeds: 0,
            vacantBeds: 0,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else {
        for (const floor of removedFloors) {
          transaction.delete(pgRef.collection('floors').doc(floorIdFor(floor.floorNumber)));
        }
      }

      transaction.update(pgRef, {
        floorCount: nextFloorCount,
        'counts.totalFloors': nextFloorCount,
        updatedAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'pg.floor_count.update',
          targetType: 'pg',
          targetId: input.pgId,
          pgId: input.pgId,
          summary: `Changed floor count from ${currentFloorCount} to ${nextFloorCount}.`,
          metadata: { previousFloorCount: currentFloorCount, floorCount: nextFloorCount },
        }),
      );
    });

    return { pg: await readPgDetails(input.pgId) };
  },
);

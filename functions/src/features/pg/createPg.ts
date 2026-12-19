import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { DEFAULT_PG_SETTINGS_INPUT, createPgCallableSchema } from '../../../../shared/schemas/pg';
import type { CreatePgResult } from '../../../../shared/types/pg';
import { floorIdFor, floorLabel } from '../../../../shared/utils/pg';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { readPgDetails, toStoredAddress } from './helpers';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const createPg = defineCallable<unknown, CreatePgResult>('createPg', async (request) => {
  const actor = await requireActiveOwner(request);
  const input = parseInput(createPgCallableSchema, request.data);
  const pgRef = db.collection('pgs').doc();
  const pgId = pgRef.id;
  const userRef = db.collection('users').doc(actor.uid);
  const idempotencyRef = db
    .collection('idempotencyKeys')
    .doc(`${actor.uid}_createPg_${input.idempotencyKey}`);

  let replayPgId: string | null = null;

  await db.runTransaction(async (transaction) => {
    const userSnapshot = await transaction.get(userRef);
    const idempotencySnapshot = await transaction.get(idempotencyRef);
    const userData: Record<string, unknown> | undefined = userSnapshot.data();

    if (!userSnapshot.exists || !userData) {
      throw new FunctionError(
        'permission-denied',
        ERROR_CODES.PROFILE_NOT_FOUND,
        'Your account profile is missing. Contact the administrator.',
      );
    }

    if (userData.status !== 'active' || userData.role !== 'pg_owner') {
      throw new FunctionError(
        'permission-denied',
        ERROR_CODES.FORBIDDEN,
        'You do not have permission to create a PG.',
      );
    }

    if (userData.mustChangePassword !== false) {
      throw new FunctionError(
        'permission-denied',
        ERROR_CODES.FORBIDDEN,
        'Change your temporary password before continuing.',
      );
    }

    if (idempotencySnapshot.exists) {
      const previous: Record<string, unknown> | undefined = idempotencySnapshot.data();
      if (
        previous?.status === 'completed' &&
        typeof previous.resultRef === 'string' &&
        previous.resultRef !== ''
      ) {
        replayPgId = previous.resultRef;
        return;
      }

      throw new FunctionError(
        'failed-precondition',
        ERROR_CODES.REQUEST_FAILED,
        'This request was already used. Try again with a new request.',
      );
    }

    const now = FieldValue.serverTimestamp();
    const address = toStoredAddress(input.address);

    transaction.create(pgRef, {
      id: pgId,
      name: input.name,
      address,
      contactNumber: input.contactNumber,
      ownerId: actor.uid,
      ownerName: actor.displayName,
      ownerEmail: actor.email,
      status: 'active',
      floorCount: input.floorCount,
      settings: {
        timezone: DEFAULT_PG_SETTINGS_INPUT.timezone,
        currency: 'INR',
        rentDueDay: DEFAULT_PG_SETTINGS_INPUT.rentDueDay,
        remindersEnabled: DEFAULT_PG_SETTINGS_INPUT.remindersEnabled,
        reminderDaysBefore: [...DEFAULT_PG_SETTINGS_INPUT.reminderDaysBefore],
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
      createdAt: now,
      updatedAt: now,
      createdBy: actor.uid,
    });

    for (let floorNumber = 0; floorNumber < input.floorCount; floorNumber += 1) {
      const floorId = floorIdFor(floorNumber);
      transaction.create(pgRef.collection('floors').doc(floorId), {
        id: floorId,
        pgId,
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

    transaction.update(userRef, {
      pgIds: FieldValue.arrayUnion(pgId),
      updatedAt: now,
    });

    transaction.create(
      newAuditRef(),
      createAuditData({
        actorUid: actor.uid,
        actorRole: 'pg_owner',
        action: 'pg.create',
        targetType: 'pg',
        targetId: pgId,
        pgId,
        summary: `Created PG ${input.name}.`,
        metadata: { floorCount: input.floorCount },
      }),
    );

    transaction.create(idempotencyRef, {
      uid: actor.uid,
      operation: 'createPg',
      clientKey: input.idempotencyKey,
      status: 'completed',
      resultRef: pgId,
      resultSummary: { pgId },
      createdAt: now,
      expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
    });
  });

  const pg = await readPgDetails(replayPgId ?? pgId);
  return { pg };
});

import { FieldValue } from 'firebase-admin/firestore';

import { updatePgCallableSchema } from '../../../../shared/schemas/pg';
import type { UpdatePgResult } from '../../../../shared/types/pg';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { readOwnedPgForUpdate, readPgDetails, toStoredAddress } from './helpers';

export const updatePg = defineCallable<unknown, UpdatePgResult>('updatePg', async (request) => {
  const actor = await requireActiveOwner(request);
  const input = parseInput(updatePgCallableSchema, request.data);
  const pgRef = db.collection('pgs').doc(input.pgId);

  await db.runTransaction(async (transaction) => {
    await readOwnedPgForUpdate(transaction, actor, input.pgId);
    const now = FieldValue.serverTimestamp();

    transaction.update(pgRef, {
      name: input.name,
      contactNumber: input.contactNumber,
      address: toStoredAddress(input.address),
      updatedAt: now,
    });

    transaction.create(
      newAuditRef(),
      createAuditData({
        actorUid: actor.uid,
        actorRole: 'pg_owner',
        action: 'pg.update',
        targetType: 'pg',
        targetId: input.pgId,
        pgId: input.pgId,
        summary: `Updated PG profile for ${input.name}.`,
      }),
    );
  });

  return { pg: await readPgDetails(input.pgId) };
});

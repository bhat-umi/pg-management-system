import { FieldValue } from 'firebase-admin/firestore';

import { updatePgSettingsCallableSchema } from '../../../../shared/schemas/pg';
import type { UpdatePgSettingsResult } from '../../../../shared/types/pg';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';

import { readOwnedPgForUpdate, readPgDetails } from './helpers';

export const updatePgSettings = defineCallable<unknown, UpdatePgSettingsResult>(
  'updatePgSettings',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updatePgSettingsCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const now = FieldValue.serverTimestamp();

      transaction.update(pgRef, {
        settings: {
          timezone: input.settings.timezone,
          currency: 'INR',
          rentDueDay: input.settings.rentDueDay,
          remindersEnabled: input.settings.remindersEnabled,
          reminderDaysBefore: input.settings.reminderDaysBefore,
        },
        updatedAt: now,
      });

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'pg.settings.update',
          targetType: 'pg',
          targetId: input.pgId,
          pgId: input.pgId,
          summary: 'Updated PG settings.',
          metadata: {
            rentDueDay: input.settings.rentDueDay,
            remindersEnabled: input.settings.remindersEnabled,
          },
        }),
      );
    });

    return { pg: await readPgDetails(input.pgId) };
  },
);

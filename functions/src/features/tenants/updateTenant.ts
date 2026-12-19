import { FieldValue } from 'firebase-admin/firestore';

import { ERROR_CODES } from '../../../../shared/constants/errors';
import { updateTenantCallableSchema } from '../../../../shared/schemas/billing';
import type { UpdateTenantResult } from '../../../../shared/types/billing';

import { createAuditData, newAuditRef } from '../../lib/audit';
import { requireActiveOwner } from '../../lib/authz';
import { defineCallable } from '../../lib/callable';
import { FunctionError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { parseInput } from '../../lib/validation';
import { readOwnedPgForUpdate } from '../pg/helpers';

import { readTenant } from './helpers';

export const updateTenant = defineCallable<unknown, UpdateTenantResult>(
  'updateTenant',
  async (request) => {
    const actor = await requireActiveOwner(request);
    const input = parseInput(updateTenantCallableSchema, request.data);
    const pgRef = db.collection('pgs').doc(input.pgId);
    const tenantRef = pgRef.collection('tenants').doc(input.tenantId);

    await db.runTransaction(async (transaction) => {
      await readOwnedPgForUpdate(transaction, actor, input.pgId);
      const tenantSnapshot = await transaction.get(tenantRef);
      const tenantData: Record<string, unknown> | undefined = tenantSnapshot.data();
      if (!tenantSnapshot.exists || !tenantData) {
        throw new FunctionError(
          'not-found',
          ERROR_CODES.TENANT_NOT_FOUND,
          'This tenant no longer exists.',
        );
      }

      const oldName = typeof tenantData.fullName === 'string' ? tenantData.fullName : '';
      const nameChanged = oldName !== input.fullName;
      const assignment = tenantData.currentAssignment;
      const bedId =
        typeof assignment === 'object' &&
        assignment !== null &&
        typeof (assignment as Record<string, unknown>).bedId === 'string'
          ? ((assignment as Record<string, unknown>).bedId as string)
          : null;

      const bedRef = bedId ? pgRef.collection('beds').doc(bedId) : null;
      const bedSnapshot = nameChanged && bedId && bedRef ? await transaction.get(bedRef) : null;

      const billsQuery = pgRef.collection('rentBills').where('tenantId', '==', input.tenantId);
      const billsSnapshot = await transaction.get(billsQuery);

      const now = FieldValue.serverTimestamp();
      transaction.update(tenantRef, {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        emergencyContact: input.emergencyContact,
        depositReceivedPaise: input.depositReceivedPaise,
        updatedAt: now,
      });

      if (nameChanged && bedSnapshot?.exists) {
        transaction.update(bedSnapshot.ref, {
          currentTenantName: input.fullName,
          updatedAt: now,
        });
      }

      if (nameChanged) {
        for (const billDoc of billsSnapshot.docs) {
          const bill = billDoc.data();
          if (bill.status === 'unpaid' || bill.status === 'partial') {
            transaction.update(billDoc.ref, {
              tenantName: input.fullName,
              updatedAt: now,
            });
          }
        }
      }

      transaction.create(
        newAuditRef(),
        createAuditData({
          actorUid: actor.uid,
          actorRole: 'pg_owner',
          action: 'tenant.update',
          targetType: 'tenant',
          targetId: input.tenantId,
          pgId: input.pgId,
          summary: `Updated tenant ${input.fullName}.`,
          metadata: { nameChanged },
        }),
      );
    });

    return { tenant: await readTenant(input.pgId, input.tenantId) };
  },
);

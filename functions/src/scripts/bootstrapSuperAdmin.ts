import { FieldValue } from 'firebase-admin/firestore';

import { findAuthUserByEmail } from '../features/admin/helpers';
import { auth, db } from '../lib/firebase';
import { generateTemporaryPassword } from '../lib/password';

/**
 * One-time operator script. It creates or repairs a Super Admin account and
 * prints a temporary password once. It is never deployed as a callable.
 *
 * Usage: npm --prefix functions run bootstrap:admin -- admin@example.com "Admin Name"
 */
async function main() {
  const emailArg = process.argv[2];
  const displayNameArg = process.argv[3];

  if (!emailArg || !emailArg.includes('@')) {
    console.error('Usage: npm --prefix functions run bootstrap:admin -- <email> ["Display Name"]');
    process.exitCode = 1;
    return;
  }

  const email = emailArg.trim().toLowerCase();
  const displayName = displayNameArg?.trim() || 'Super Admin';
  const existingAuthUser = await findAuthUserByEmail(email);

  if (existingAuthUser) {
    const profileSnapshot = await db.collection('users').doc(existingAuthUser.uid).get();
    const profile = profileSnapshot.data();
    if (profile && profile.role !== 'super_admin') {
      throw new Error(
        'This email belongs to a non-admin account. Use a different email for the Super Admin.',
      );
    }
  }

  const temporaryPassword = generateTemporaryPassword();
  let user = existingAuthUser;

  if (user) {
    await auth.updateUser(user.uid, {
      password: temporaryPassword,
      displayName,
      disabled: false,
    });
  } else {
    user = await auth.createUser({ email, password: temporaryPassword, displayName });
  }

  await auth.setCustomUserClaims(user.uid, { role: 'super_admin' });
  await auth.revokeRefreshTokens(user.uid);

  const userRef = db.collection('users').doc(user.uid);
  const existingSnapshot = await userRef.get();
  const existingData: Record<string, unknown> | undefined = existingSnapshot.data();
  const existing = existingData ?? {};
  const now = FieldValue.serverTimestamp();

  await userRef.set(
    {
      uid: user.uid,
      email,
      displayName,
      phone: typeof existing.phone === 'string' ? existing.phone : null,
      role: 'super_admin',
      status: 'active',
      mustChangePassword: false,
      pgIds: [],
      lastLoginAt: existing.lastLoginAt ?? null,
      createdAt: existing.createdAt ?? now,
      updatedAt: now,
      createdBy: null,
      disabledAt: null,
    },
    { merge: true },
  );

  await db.collection('auditLogs').add({
    actorUid: 'system',
    actorRole: 'system',
    action: 'admin.bootstrap',
    targetType: 'user',
    targetId: user.uid,
    pgId: null,
    summary: `Bootstrapped Super Admin account for ${email}.`,
    metadata: {},
    requestId: null,
    createdAt: now,
  });

  console.log(`Super Admin account is ready: ${email}`);
  console.log(`Temporary sign-in password (shown once): ${temporaryPassword}`);
  console.log('Sign in at /admin/login. Keep this password safe.');
}

main().catch((error: unknown) => {
  console.error('Bootstrap failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

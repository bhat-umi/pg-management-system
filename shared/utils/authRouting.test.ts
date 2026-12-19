import { describe, expect, it } from 'vitest';

import {
  ADMIN_HOME_PATH,
  CHANGE_PASSWORD_PATH,
  OWNER_HOME_PATH,
  resolveHomePath,
} from './authRouting';

describe('resolveHomePath', () => {
  it('sends a Super Admin to the admin owner list', () => {
    expect(resolveHomePath('super_admin')).toBe(ADMIN_HOME_PATH);
    expect(resolveHomePath('super_admin', true)).toBe(ADMIN_HOME_PATH);
  });

  it('sends an owner with a temporary password to the password page', () => {
    expect(resolveHomePath('pg_owner', true)).toBe(CHANGE_PASSWORD_PATH);
  });

  it('sends an owner with a changed password to the owner area', () => {
    expect(resolveHomePath('pg_owner', false)).toBe(OWNER_HOME_PATH);
    expect(resolveHomePath('pg_owner')).toBe(OWNER_HOME_PATH);
  });
});

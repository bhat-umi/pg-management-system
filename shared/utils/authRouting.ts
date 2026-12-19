import { PG_OWNER_ROLE, type UserRole } from '../constants/auth';

export const LOGIN_PATH = '/login';
export const ADMIN_LOGIN_PATH = '/admin/login';
export const CHANGE_PASSWORD_PATH = '/change-password';
export const FORBIDDEN_PATH = '/app/forbidden';
export const OWNER_HOME_PATH = '/app';
export const ADMIN_HOME_PATH = '/admin/owners';

export function resolveHomePath(role: UserRole, mustChangePassword = false): string {
  if (role !== PG_OWNER_ROLE) {
    return ADMIN_HOME_PATH;
  }

  if (mustChangePassword) {
    return CHANGE_PASSWORD_PATH;
  }

  return OWNER_HOME_PATH;
}

export function isOwnerRole(role: UserRole): boolean {
  return role === PG_OWNER_ROLE;
}

import type { AccountStatus, UserRole } from '../constants/auth';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string | null;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword: boolean;
  pgIds: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OwnerSummary {
  uid: string;
  email: string;
  displayName: string;
  phone: string | null;
  status: AccountStatus;
  mustChangePassword: boolean;
  pgIds: string[];
  createdAt: string | null;
}

export interface CreateOwnerResult {
  owner: OwnerSummary;
  /**
   * Present only on the first successful call. A replay with the same
   * idempotency key returns null and the admin can reissue a temporary password.
   */
  temporaryPassword: string | null;
}

export interface ReissueTemporaryPasswordResult {
  owner: OwnerSummary;
  temporaryPassword: string;
}

export interface UpdateOwnerResult {
  owner: OwnerSummary;
}

export interface DeleteOwnerResult {
  uid: string;
}

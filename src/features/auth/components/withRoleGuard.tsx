import type { ComponentType } from 'react';

import type { UserRole } from '@shared/constants/auth';
import { LOGIN_PATH } from '@shared/utils/authRouting';

import { RequireRole } from './RequireRole';

/**
 * HOC form of the role guard for route elements and pages.
 */
export function withRoleGuard<P extends object>(
  WrappedComponent: ComponentType<P>,
  allowedRoles: readonly UserRole[],
  loginPath: string = LOGIN_PATH,
) {
  function GuardedComponent(props: P) {
    return (
      <RequireRole roles={allowedRoles} loginPath={loginPath}>
        <WrappedComponent {...props} />
      </RequireRole>
    );
  }

  GuardedComponent.displayName = `withRoleGuard(${WrappedComponent.displayName ?? WrappedComponent.name ?? 'Component'})`;
  return GuardedComponent;
}

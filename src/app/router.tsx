import { createBrowserRouter, Navigate } from 'react-router-dom';

import {
  ADMIN_LOGIN_PATH,
  ADMIN_HOME_PATH,
  CHANGE_PASSWORD_PATH,
  LOGIN_PATH,
  resolveHomePath,
} from '@shared/utils/authRouting';

import { FullPageLoader } from '@/components/common/FullPageLoader';
import { NotFoundPage } from '@/components/common/NotFoundPage';

import { AdminPgsPage } from '@/features/admin/pages/AdminPgsPage';
import { AdminOwnersPage } from '@/features/admin/pages/AdminOwnersPage';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import {
  RequireInitialPasswordChange,
  RequirePasswordChanged,
} from '@/features/auth/components/RequireInitialPasswordChange';
import { RequirePg } from '@/features/auth/components/RequirePg';
import { RequireRole } from '@/features/auth/components/RequireRole';
import { withRoleGuard } from '@/features/auth/components/withRoleGuard';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { ForbiddenPage } from '@/features/auth/pages/ForbiddenPage';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import { PaymentsPage } from '@/features/payments/pages/PaymentsPage';
import { ExpensesPage } from '@/features/expenses/index';
import { ComplaintsPage } from '@/features/complaints/index';
import { NoticesPage } from '@/features/notices/index';
import { RemindersPage } from '@/features/reminders/index';
import { ReportsPage } from '@/features/reports/index';
import { PgProvider } from '@/features/pg/context/PgProvider';
import { PgNewPage } from '@/features/pg/pages/PgNewPage';
import { PgSettingsPage } from '@/features/pg/pages/PgSettingsPage';
import { RoomsPage } from '@/features/rooms/pages/RoomsPage';
import { BillsPage } from '@/features/tenants/pages/BillsPage';
import { TenantDetailPage } from '@/features/tenants/pages/TenantDetailPage';
import { TenantsPage } from '@/features/tenants/pages/TenantsPage';

import { AdminLayout } from './layouts/AdminLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { OwnerLayout } from './layouts/OwnerLayout';

const GuardedAdminOwnersPage = withRoleGuard(AdminOwnersPage, ['super_admin'], ADMIN_LOGIN_PATH);
const GuardedAdminPgsPage = withRoleGuard(AdminPgsPage, ['super_admin'], ADMIN_LOGIN_PATH);

function RootRedirect() {
  const { status, profile } = useAuth();

  if (status === 'bootstrapping') {
    return <FullPageLoader label="Opening PG Manager…" />;
  }

  if (status === 'signed_out' || !profile) {
    return <Navigate to={LOGIN_PATH} replace />;
  }

  return <Navigate to={resolveHomePath(profile.role, profile.mustChangePassword)} replace />;
}

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: LOGIN_PATH, element: <LoginPage portal="owner" /> },
      { path: ADMIN_LOGIN_PATH, element: <LoginPage portal="admin" /> },
      {
        path: CHANGE_PASSWORD_PATH,
        element: (
          <RequireAuth>
            <RequireInitialPasswordChange>
              <ChangePasswordPage />
            </RequireInitialPasswordChange>
          </RequireAuth>
        ),
      },
    ],
  },
  {
    path: '/admin',
    element: (
      <RequireAuth loginPath={ADMIN_LOGIN_PATH}>
        <RequireRole roles={['super_admin']} loginPath={ADMIN_LOGIN_PATH}>
          <AdminLayout />
        </RequireRole>
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to={ADMIN_HOME_PATH} replace /> },
      { path: 'owners', element: <GuardedAdminOwnersPage /> },
      { path: 'pgs', element: <GuardedAdminPgsPage /> },
    ],
  },
  {
    path: '/app/forbidden',
    element: (
      <RequireAuth>
        <ForbiddenPage />
      </RequireAuth>
    ),
  },
  {
    path: '/app',
    element: (
      <RequireAuth>
        <RequireRole roles={['pg_owner']}>
          <RequirePasswordChanged>
            <PgProvider>
              <OwnerLayout />
            </PgProvider>
          </RequirePasswordChanged>
        </RequireRole>
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: (
          <RequirePg>
            <Navigate to="/app/dashboard" replace />
          </RequirePg>
        ),
      },
      {
        path: 'dashboard',
        element: (
          <RequirePg>
            <DashboardPage />
          </RequirePg>
        ),
      },
      {
        path: 'tenants',
        element: (
          <RequirePg>
            <TenantsPage />
          </RequirePg>
        ),
      },
      {
        path: 'tenants/:tenantId',
        element: (
          <RequirePg>
            <TenantDetailPage />
          </RequirePg>
        ),
      },
      {
        path: 'bills',
        element: (
          <RequirePg>
            <BillsPage />
          </RequirePg>
        ),
      },
      {
        path: 'payments',
        element: (
          <RequirePg>
            <PaymentsPage />
          </RequirePg>
        ),
      },
      {
        path: 'expenses',
        element: (
          <RequirePg>
            <ExpensesPage />
          </RequirePg>
        ),
      },
      {
        path: 'complaints',
        element: (
          <RequirePg>
            <ComplaintsPage />
          </RequirePg>
        ),
      },
      {
        path: 'notices',
        element: (
          <RequirePg>
            <NoticesPage />
          </RequirePg>
        ),
      },
      {
        path: 'reminders',
        element: (
          <RequirePg>
            <RemindersPage />
          </RequirePg>
        ),
      },
      {
        path: 'reports',
        element: (
          <RequirePg>
            <ReportsPage />
          </RequirePg>
        ),
      },
      {
        path: 'rooms',
        element: (
          <RequirePg>
            <RoomsPage />
          </RequirePg>
        ),
      },
      {
        path: 'settings',
        element: (
          <RequirePg>
            <PgSettingsPage />
          </RequirePg>
        ),
      },
      { path: 'pg/new', element: <PgNewPage /> },
    ],
  },
  { path: '/', element: <RootRedirect /> },
  { path: '*', element: <NotFoundPage /> },
]);

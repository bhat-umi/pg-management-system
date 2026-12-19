import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { UserProfile } from '@shared/types/auth';

import { makePg, makeProfile } from '@/test/fixtures';

import { PgContext, type PgContextValue } from '@/features/pg/context/pg-context';

import { AuthContext, type AuthContextValue, type AuthStatus } from '../context/auth-context';
import { RequireAuth } from './RequireAuth';
import { RequireInitialPasswordChange } from './RequireInitialPasswordChange';
import { RequirePg } from './RequirePg';
import { RequireRole } from './RequireRole';
import { withRoleGuard } from './withRoleGuard';

function makeAuthValue(profile: UserProfile | null): AuthContextValue {
  let status: AuthStatus = 'signed_out';
  if (profile) {
    status =
      profile.role === 'pg_owner' && profile.mustChangePassword
        ? 'needs_password_change'
        : 'authenticated';
  }

  return {
    status,
    profile,
    initError: null,
    signIn: vi.fn(async () => {
      throw new Error('Not used in guard tests.');
    }),
    signOut: vi.fn(async () => undefined),
    changeInitialPassword: vi.fn(async () => {
      throw new Error('Not used in guard tests.');
    }),
    sendPasswordResetEmail: vi.fn(async () => undefined),
  };
}

function renderWithAuth(
  element: ReactElement,
  auth: AuthContextValue,
  initialPath = '/admin/owners',
) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/login" element={<p>owner login page</p>} />
          <Route path="/admin/login" element={<p>admin login page</p>} />
          <Route path="/app/forbidden" element={<p>forbidden page</p>} />
          <Route path="/change-password" element={<p>change password page</p>} />
          <Route path="/app" element={<p>owner app home</p>} />
          <Route path="/app/pg/new" element={<p>pg new page</p>} />
          <Route path="/admin/owners" element={element} />
          {/* A neutral route for guard tests that redirect elsewhere. */}
          <Route path="/guard-test" element={element} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function makePgValue(overrides: Partial<PgContextValue> = {}): PgContextValue {
  return {
    pgs: [],
    activePgs: [],
    selectedPgId: null,
    selectedPg: null,
    isLoading: false,
    error: null,
    selectPg: vi.fn(),
    refreshPgs: vi.fn(),
    ...overrides,
  };
}

describe('RequireAuth', () => {
  it('sends a signed-out visitor to the admin login page', () => {
    renderWithAuth(
      <RequireAuth loginPath="/admin/login">
        <p>secret admin content</p>
      </RequireAuth>,
      makeAuthValue(null),
    );

    expect(screen.getByText('admin login page')).toBeInTheDocument();
    expect(screen.queryByText('secret admin content')).not.toBeInTheDocument();
  });
});

describe('RequireRole', () => {
  it('sends a PG Owner to the forbidden page on an admin route', () => {
    renderWithAuth(
      <RequireRole roles={['super_admin']} loginPath="/admin/login">
        <p>secret admin content</p>
      </RequireRole>,
      makeAuthValue(makeProfile({ role: 'pg_owner' })),
    );

    expect(screen.getByText('forbidden page')).toBeInTheDocument();
    expect(screen.queryByText('secret admin content')).not.toBeInTheDocument();
  });

  it('allows a Super Admin through the HOC role guard', () => {
    const GuardedPage = withRoleGuard(
      function GuardedPage() {
        return <p>admin owner page</p>;
      },
      ['super_admin'],
      '/admin/login',
    );

    renderWithAuth(<GuardedPage />, makeAuthValue(makeProfile({ role: 'super_admin', pgIds: [] })));

    expect(screen.getByText('admin owner page')).toBeInTheDocument();
  });
});

describe('RequireInitialPasswordChange', () => {
  it('shows the password page to an owner with a temporary password', () => {
    renderWithAuth(
      <RequireInitialPasswordChange>
        <p>change password content</p>
      </RequireInitialPasswordChange>,
      makeAuthValue(makeProfile({ mustChangePassword: true })),
      '/guard-test',
    );

    expect(screen.getByText('change password content')).toBeInTheDocument();
  });

  it('sends an owner with a changed password to the owner area', () => {
    renderWithAuth(
      <RequireInitialPasswordChange>
        <p>change password content</p>
      </RequireInitialPasswordChange>,
      makeAuthValue(makeProfile({ mustChangePassword: false })),
      '/guard-test',
    );

    expect(screen.getByText('owner app home')).toBeInTheDocument();
    expect(screen.queryByText('change password content')).not.toBeInTheDocument();
  });
});

describe('RequirePg', () => {
  function renderPgGuard(pgValue: PgContextValue) {
    return render(
      <PgContext.Provider value={pgValue}>
        <MemoryRouter
          initialEntries={['/app/dashboard']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <Routes>
            <Route path="/app/pg/new" element={<p>pg new page</p>} />
            <Route
              path="/app/dashboard"
              element={
                <RequirePg>
                  <p>dashboard content</p>
                </RequirePg>
              }
            />
          </Routes>
        </MemoryRouter>
      </PgContext.Provider>,
    );
  }

  it('sends an owner without a PG to the PG setup route', () => {
    renderPgGuard(makePgValue());

    expect(screen.getByText('pg new page')).toBeInTheDocument();
    expect(screen.queryByText('dashboard content')).not.toBeInTheDocument();
  });

  it('renders the page when a PG is selected', () => {
    const pg = makePg();
    renderPgGuard(
      makePgValue({
        pgs: [pg],
        activePgs: [pg],
        selectedPgId: pg.id,
        selectedPg: pg,
      }),
    );

    expect(screen.getByText('dashboard content')).toBeInTheDocument();
  });

  it('shows a loader while PGs are loading', () => {
    renderPgGuard(makePgValue({ isLoading: true }));

    expect(screen.getByText('Loading your PGs…')).toBeInTheDocument();
  });
});

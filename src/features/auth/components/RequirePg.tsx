import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FullPageLoader } from '@/components/common/FullPageLoader';

import { usePg } from '@/features/pg/hooks/usePg';

/**
 * Requires a selected active PG. An owner without a PG is sent to the PG setup
 * route. A read error is shown with a retry action instead of a redirect loop.
 */
export function RequirePg({ children }: { children: ReactNode }) {
  const { isLoading, error, selectedPgId, refreshPgs } = usePg();

  if (isLoading) {
    return <FullPageLoader label="Loading your PGs…" />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Alert variant="destructive">
          <AlertTitle>Could not load your PGs</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{error.message}</p>
            <Button type="button" variant="outline" size="sm" onClick={refreshPgs}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!selectedPgId) {
    return <Navigate to="/app/pg/new" replace />;
  }

  return <>{children}</>;
}

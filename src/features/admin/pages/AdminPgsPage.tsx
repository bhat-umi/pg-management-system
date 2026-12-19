import { Building2, RefreshCw } from 'lucide-react';

import { formatDateTime } from '@shared/utils/format';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

import { normalizeError } from '@/lib/errors';

import { useAdminPgs } from '../hooks/useAdminOwners';

export function AdminPgsPage() {
  const pgsQuery = useAdminPgs();
  const pgs = pgsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">PGs</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Every PG and its owner. Tenant and payment records stay private to the owner.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => void pgsQuery.refetch()}
          disabled={pgsQuery.isFetching}
        >
          <RefreshCw
            className={pgsQuery.isFetching ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {pgsQuery.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2" aria-label="Loading PGs">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-40 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : pgsQuery.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load PGs</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{normalizeError(pgsQuery.error).message}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void pgsQuery.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : pgs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No PGs yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              When an owner creates a PG from the owner area, it will appear here with the owner’s
              details.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="PGs">
          {pgs.map((pg) => (
            <li key={pg.id}>
              <Card className="h-full">
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold">{pg.name}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {pg.floorCount} {pg.floorCount === 1 ? 'floor' : 'floors'}
                      </p>
                    </div>
                    <Badge variant={pg.status === 'active' ? 'success' : 'secondary'}>
                      {pg.status === 'active' ? 'Active' : 'Archived'}
                    </Badge>
                  </div>

                  <dl className="space-y-1.5 text-sm">
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-muted-foreground">Owner</dt>
                      <dd className="min-w-0 font-medium">{pg.ownerName}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-muted-foreground">Email</dt>
                      <dd className="min-w-0 truncate">{pg.ownerEmail}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-muted-foreground">Created</dt>
                      <dd>{formatDateTime(pg.createdAt)}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

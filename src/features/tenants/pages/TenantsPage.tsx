import { Plus, RefreshCw, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { formatBillingMonth, formatDateOnly } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

import { normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';
import { useVacantBeds } from '@/features/rooms/hooks/useRooms';

import { TenantForm } from '../components/TenantForm';
import { useCreateTenant, useTenants } from '../hooks/useTenants';

export function TenantsPage() {
  const navigate = useNavigate();
  const { selectedPgId, selectedPg } = usePg();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);

  const tenantsQuery = useTenants(selectedPgId, search);
  const vacantBedsQuery = useVacantBeds(selectedPgId);
  const createTenant = useCreateTenant(selectedPgId ?? '');

  const tenants = tenantsQuery.data ?? [];
  const vacantBeds = vacantBedsQuery.data ?? [];
  const loadError = tenantsQuery.error ? normalizeError(tenantsQuery.error) : null;
  const formError = showForm && createTenant.error ? normalizeError(createTenant.error) : null;
  const refresh = () => {
    void tenantsQuery.refetch();
    void vacantBedsQuery.refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Tenants</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Active tenants in {selectedPg?.name ?? 'the selected PG'}. Search by name or phone.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh tenants"
            title="Refresh tenants"
            onClick={refresh}
            disabled={tenantsQuery.isFetching}
          >
            <RefreshCw
              className={tenantsQuery.isFetching ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            onClick={() => {
              createTenant.reset();
              setShowForm((value) => !value);
            }}
          >
            <Plus aria-hidden="true" />
            Add tenant
          </Button>
        </div>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Add a tenant</CardTitle>
            <CardDescription>
              Pick a vacant bed and the joining date. The first monthly bill is created now with the
              full month rent. Adjust it on the Bills page for a partial month.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TenantForm
              mode="create"
              vacantBeds={vacantBeds}
              isPending={createTenant.isPending || vacantBedsQuery.isLoading}
              error={formError}
              onSubmit={async (values) => {
                const result = await createTenant.mutateAsync(values);
                setShowForm(false);
                toast.success(
                  `Tenant added. Bill for ${formatBillingMonth(result.bill.billingMonth)} is ready.`,
                );
                navigate(`/app/tenants/${result.tenant.id}`);
              }}
              onCancel={() => {
                setShowForm(false);
                createTenant.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-md">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <label htmlFor="tenant-search" className="sr-only">
          Search tenants by name or phone
        </label>
        <Input
          id="tenant-search"
          type="search"
          placeholder="Search by name or phone"
          className="pl-9"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {tenantsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading tenants">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-40 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load tenants</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : tenants.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Users className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">
              {search.trim() === '' ? 'No active tenants yet' : 'No tenants match your search'}
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {search.trim() === ''
                ? 'Add a tenant and pick a vacant bed. Their first bill is created at the same time.'
                : 'Try another name or phone number, or clear the search.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Tenants">
          {tenants.map((tenant) => (
            <li key={tenant.id}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold tracking-tight">
                        {tenant.fullName}
                      </h2>
                      <p className="text-sm text-muted-foreground">{tenant.phone}</p>
                    </div>
                    <Badge variant={tenant.hasDues ? 'warning' : 'success'}>
                      {tenant.hasDues ? `${formatPaise(tenant.outstandingPaise)} due` : 'No dues'}
                    </Badge>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Room / bed</dt>
                      <dd className="font-medium">
                        {tenant.currentAssignment
                          ? `Room ${tenant.currentAssignment.roomNumber} · ${tenant.currentAssignment.bedLabel}`
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Joining date</dt>
                      <dd className="font-medium">{formatDateOnly(tenant.joiningDate)}</dd>
                    </div>
                  </dl>
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link to={`/app/tenants/${tenant.id}`}>View details</Link>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

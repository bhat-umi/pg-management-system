import {
  BedDouble,
  Building2,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Megaphone,
  ReceiptText,
  Settings,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { currentBillingMonth, formatDateOnly, formatBillingMonth } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { isDemoMode } from '@/lib/demo/mode';
import { normalizeError } from '@/lib/errors';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useDashboardSummary } from '@/features/dashboard/hooks/useDashboardSummary';
import { useNotices } from '@/features/notices/hooks/useNotices';
import { usePg } from '@/features/pg/hooks/usePg';
import { usePgDetails } from '@/features/pg/hooks/usePgMutations';

export function DashboardPage() {
  const { profile } = useAuth();
  const demo = isDemoMode();
  const { selectedPg, selectedPgId } = usePg();
  const month = currentBillingMonth();
  const detailsQuery = usePgDetails(selectedPgId);
  const summaryQuery = useDashboardSummary(selectedPgId, month);
  const noticesQuery = useNotices(selectedPgId);

  const counts = detailsQuery.data?.counts ?? null;
  const summary = summaryQuery.data ?? null;
  const loadError =
    detailsQuery.error || summaryQuery.error
      ? normalizeError(detailsQuery.error ?? summaryQuery.error)
      : null;
  const loading = detailsQuery.isLoading || summaryQuery.isLoading;

  const stats = [
    { label: 'Floors', value: counts?.totalFloors ?? detailsQuery.data?.floorCount ?? '—' },
    { label: 'Rooms', value: counts?.totalRooms ?? '—' },
    { label: 'Total beds', value: counts?.totalBeds ?? '—' },
    {
      label: 'Occupancy',
      value: summary ? `${summary.occupancyPercent}%` : '—',
    },
  ];

  const moneyStats = [
    {
      label: 'Billed this month',
      value: summary ? formatPaise(summary.billedPaise) : '—',
      hint: formatBillingMonth(month),
    },
    {
      label: 'Collected this month',
      value: summary ? formatPaise(summary.collectedPaise) : '—',
      hint: 'Cash, UPI, card, bank, cheque',
    },
    {
      label: 'Due this month',
      value: summary ? formatPaise(summary.duePaise) : '—',
      hint: summary ? `${summary.activeTenants} active tenants` : ' ',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Welcome, {profile?.displayName ?? 'Owner'}. {demo ? 'Sample' : 'Live'} totals for{' '}
          {selectedPg?.name ?? 'your PG'}.
        </p>
      </div>

      {loadError && (
        <Alert variant="destructive">
          <AlertTitle>Could not load the dashboard</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void detailsQuery.refetch();
                void summaryQuery.refetch();
              }}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Occupancy summary">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">
                {loading ? '…' : stat.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-3" aria-label="Rent summary for the month">
        {moneyStats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                <IndianRupee className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-1 text-2xl font-semibold tracking-tight">
                {loading ? '…' : stat.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              Tenants and beds
            </CardTitle>
            <CardDescription>Current occupancy from your rooms and active tenants.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Active tenants</dt>
                <dd className="mt-1 text-xl font-semibold">
                  {summary?.activeTenants ?? counts?.activeTenants ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Occupied beds</dt>
                <dd className="mt-1 text-xl font-semibold">
                  {summary?.occupiedBeds ?? counts?.occupiedBeds ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Vacant beds</dt>
                <dd className="mt-1 text-xl font-semibold">
                  {summary?.vacantBeds ?? counts?.vacantBeds ?? '—'}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link to="/app/tenants">
                  <Users aria-hidden="true" />
                  Tenants
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/app/rooms">
                  <BedDouble aria-hidden="true" />
                  Rooms &amp; beds
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              Rent and payments · {formatBillingMonth(month)}
            </CardTitle>
            <CardDescription>
              Bills, collection, and open complaints for this month.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Billed</dt>
                <dd className="mt-1 font-semibold">
                  {summary ? formatPaise(summary.billedPaise) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Collected</dt>
                <dd className="mt-1 font-semibold">
                  {summary ? formatPaise(summary.collectedPaise) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Due</dt>
                <dd className="mt-1 font-semibold">
                  {summary ? formatPaise(summary.duePaise) : '—'}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link to="/app/bills">
                  <FileText aria-hidden="true" />
                  Bills
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/app/payments">
                  <Wallet aria-hidden="true" />
                  Payments
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
              Latest notices
            </CardTitle>
            <Button asChild variant="outline" size="sm">
              <Link to="/app/notices">View all</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {noticesQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading notices…</p>
          ) : (noticesQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No notices published yet.</p>
          ) : (
            <ul className="space-y-2">
              {(noticesQuery.data ?? []).slice(0, 3).map((notice) => (
                <li key={notice.id} className="rounded-lg border bg-muted/30 p-3">
                  <p className="font-medium">{notice.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {notice.publishedAt ? formatDateOnly(notice.publishedAt.slice(0, 10)) : 'Draft'}
                    {notice.pinned ? ' · Pinned' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle>PG overview</CardTitle>
                <CardDescription>
                  Setup, settings, and open complaints for {selectedPg?.name ?? 'this PG'}.
                </CardDescription>
              </div>
            </div>
            <Badge variant="secondary">{demo ? 'Sample data' : 'Live data'}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {selectedPg && (
            <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">{selectedPg.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {selectedPg.floorCount} {selectedPg.floorCount === 1 ? 'floor' : 'floors'} ·{' '}
                  {selectedPg.status === 'active' ? 'Active' : 'Archived'} · Open complaints:{' '}
                  {summary?.openComplaints ?? counts?.openComplaints ?? 0}
                </p>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/app/bills">
                <ReceiptText aria-hidden="true" />
                View bills
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/app/settings">
                <Settings aria-hidden="true" />
                PG settings
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

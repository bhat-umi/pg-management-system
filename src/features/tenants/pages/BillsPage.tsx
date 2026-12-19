import { CalendarDays, FileText, RefreshCw, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { BILL_STATUS_LABELS } from '@shared/constants/billing';
import type { RentBillDetails } from '@shared/types/billing';
import {
  addMonthsToBillingMonth,
  currentBillingMonth,
  formatBillingMonth,
} from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { getErrorMessage, normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';

import { BillAdjustForm } from '../components/BillAdjustForm';
import { useAdjustRentBill, useBillsForMonth, useEnsureRentBills } from '../hooks/useTenants';

function statusVariant(status: RentBillDetails['status']) {
  if (status === 'paid') return 'success' as const;
  if (status === 'partial') return 'warning' as const;
  if (status === 'unpaid') return 'destructive' as const;
  return 'outline' as const;
}

export function BillsPage() {
  const { selectedPgId, selectedPg } = usePg();
  const [month, setMonth] = useState(currentBillingMonth());
  const [adjustBill, setAdjustBill] = useState<RentBillDetails | null>(null);

  const billsQuery = useBillsForMonth(selectedPgId, month);
  const ensureBills = useEnsureRentBills(selectedPgId ?? '');
  const adjustRentBill = useAdjustRentBill(selectedPgId ?? '');

  const bills = billsQuery.data ?? [];
  const liveBills = bills.filter((bill) => bill.status !== 'void');
  const billed = liveBills.reduce((sum, bill) => sum + bill.amountDuePaise, 0);
  const paid = liveBills.reduce((sum, bill) => sum + bill.amountPaidPaise, 0);
  const due = liveBills.reduce((sum, bill) => sum + Math.max(0, bill.balancePaise), 0);
  const loadError = billsQuery.error ? normalizeError(billsQuery.error) : null;
  const adjustError =
    adjustBill && adjustRentBill.error ? normalizeError(adjustRentBill.error) : null;

  const changeMonth = (next: string) => {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(next)) {
      setMonth(next);
      setAdjustBill(null);
      adjustRentBill.reset();
    }
  };

  const refresh = () => {
    void billsQuery.refetch();
  };

  const handleGenerate = async () => {
    try {
      const result = await ensureBills.mutateAsync(month);
      toast.success(
        result.created === 0
          ? 'Every active tenant already has a bill for this month.'
          : `${result.created} ${result.created === 1 ? 'bill' : 'bills'} generated for ${formatBillingMonth(month)}.`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Bills</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Monthly rent bills for {selectedPg?.name ?? 'the selected PG'}. Paid and due totals are
            for the selected month.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh bills"
            title="Refresh bills"
            onClick={refresh}
            disabled={billsQuery.isFetching}
          >
            <RefreshCw
              className={billsQuery.isFetching ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={ensureBills.isPending}
          >
            <Wand2 aria-hidden="true" />
            {ensureBills.isPending ? 'Generating…' : 'Generate bills'}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => changeMonth(addMonthsToBillingMonth(month, -1))}
            >
              Previous
            </Button>
            <div className="space-y-1">
              <Label htmlFor="bills-month" className="text-xs">
                Billing month
              </Label>
              <div className="relative">
                <CalendarDays
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="bills-month"
                  type="month"
                  value={month}
                  className="w-[11.5rem] pl-9"
                  onChange={(event) => changeMonth(event.target.value)}
                />
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => changeMonth(addMonthsToBillingMonth(month, 1))}
            >
              Next
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{formatBillingMonth(month)}</span>
            {month !== currentBillingMonth() && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => changeMonth(currentBillingMonth())}
              >
                This month
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3" aria-label="Bill totals for the month">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total billed</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{formatPaise(billed)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total paid</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{formatPaise(paid)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total due</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{formatPaise(due)}</p>
          </CardContent>
        </Card>
      </div>

      {adjustBill && (
        <Card>
          <CardHeader>
            <CardTitle>Adjust bill</CardTitle>
            <CardDescription>
              Use a discount for a partial month or concession. Use an extra charge for added costs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BillAdjustForm
              key={`${adjustBill.id}-${adjustBill.updatedAt ?? ''}`}
              bill={adjustBill}
              isPending={adjustRentBill.isPending}
              error={adjustError}
              onSubmit={async (values) => {
                await adjustRentBill.mutateAsync({ billId: adjustBill.id, input: values });
                setAdjustBill(null);
                toast.success('Bill adjusted.');
              }}
              onCancel={() => {
                setAdjustBill(null);
                adjustRentBill.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      {billsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2" aria-label="Loading bills">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-36 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load bills</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : bills.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No bills for {formatBillingMonth(month)}</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Use Generate bills to create one bill per active tenant for this month. New tenants
              get a bill when you add them.
            </p>
            <Button
              type="button"
              className="mt-5"
              onClick={() => void handleGenerate()}
              disabled={ensureBills.isPending}
            >
              <Wand2 aria-hidden="true" />
              {ensureBills.isPending ? 'Generating…' : 'Generate bills'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label="Bills">
          {bills.map((bill) => {
            const payable = bill.status === 'unpaid' || bill.status === 'partial';
            return (
              <li key={bill.id}>
                <Card>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold tracking-tight">
                          {bill.tenantName}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Room {bill.roomNumber} · {bill.bedLabel} · Due {bill.dueDate}
                        </p>
                      </div>
                      <Badge variant={statusVariant(bill.status)}>
                        {BILL_STATUS_LABELS[bill.status]}
                      </Badge>
                    </div>

                    <dl className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">Due</dt>
                        <dd className="font-semibold">{formatPaise(bill.amountDuePaise)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Paid</dt>
                        <dd className="font-semibold">{formatPaise(bill.amountPaidPaise)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Balance</dt>
                        <dd className="font-semibold">{formatPaise(bill.balancePaise)}</dd>
                      </div>
                    </dl>

                    {bill.adjustments.length > 0 && (
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {bill.adjustments.map((adjustment) => (
                          <li key={adjustment.id}>
                            <span className="font-medium text-foreground">{adjustment.label}</span>:{' '}
                            {adjustment.amountPaise < 0 ? '−' : '+'}
                            {formatPaise(Math.abs(adjustment.amountPaise))} · {adjustment.reason}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {payable && (
                        <Button asChild size="sm">
                          <Link to={`/app/payments?billId=${bill.id}`}>Record payment</Link>
                        </Button>
                      )}
                      {bill.status !== 'void' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            adjustRentBill.reset();
                            setAdjustBill(bill);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Adjust
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

import { ClipboardCopy, MessageCircle, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import type { RentBillDetails } from '@shared/types/billing';
import type { TenantDetails } from '@shared/types/billing';
import { currentBillingMonth, formatBillingMonth } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { getErrorMessage, normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';
import { useTenants } from '@/features/tenants/hooks/useTenants';
import { useBillsForMonth } from '@/features/tenants/hooks/useTenants';

import { buildReminderMessage, dueBillsByTenant, whatsappShareUrl } from '../hooks/useReminders';

export function RemindersPage() {
  const { selectedPgId, selectedPg } = usePg();
  const [month, setMonth] = useState(() => currentBillingMonth());

  const billsQuery = useBillsForMonth(selectedPgId, month);
  const tenantsQuery = useTenants(selectedPgId, '');
  const bills = billsQuery.data ?? [];
  const tenants = tenantsQuery.data ?? [];
  const dueBills = dueBillsByTenant(bills);
  const phoneByTenant = new Map(tenants.map((tenant: TenantDetails) => [tenant.id, tenant.phone]));
  const loadError = billsQuery.error ? normalizeError(billsQuery.error) : null;

  const refresh = () => {
    void billsQuery.refetch();
    void tenantsQuery.refetch();
  };

  const handleCopy = async (bill: RentBillDetails) => {
    const message = buildReminderMessage({
      pgName: selectedPg?.name ?? 'PG',
      tenantName: bill.tenantName,
      billingMonth: bill.billingMonth,
      amountPaise: bill.balancePaise,
    });
    try {
      await navigator.clipboard.writeText(message);
      toast.success('Reminder copied to clipboard.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Reminders</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Tenants with due rent for the selected month in {selectedPg?.name ?? 'the selected PG'}.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const [year, monthPart] = month.split('-');
                const date = new Date(Number(year), Number(monthPart) - 2, 1);
                setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
              }}
            >
              Previous
            </Button>
            <div className="space-y-1">
              <Label htmlFor="reminder-month" className="text-xs">
                Billing month
              </Label>
              <Input
                id="reminder-month"
                type="month"
                value={month}
                className="w-[10.5rem]"
                onChange={(event) => {
                  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value)) {
                    setMonth(event.target.value);
                  }
                }}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const [year, monthPart] = month.split('-');
                const date = new Date(Number(year), Number(monthPart), 1);
                setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
              }}
            >
              Next
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh reminders"
            onClick={refresh}
            disabled={billsQuery.isFetching}
          >
            <RefreshCw
              className={billsQuery.isFetching ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
          </Button>
        </CardContent>
      </Card>

      {billsQuery.isLoading ? (
        <div className="space-y-3" aria-label="Loading reminders">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load reminders</AlertTitle>
          <AlertDescription>{loadError.message}</AlertDescription>
        </Alert>
      ) : dueBills.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <h2 className="text-lg font-semibold">No dues for {formatBillingMonth(month)}</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Every bill for this month is paid or has no balance.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Reminders">
          {dueBills.map((bill) => {
            const phone = phoneByTenant.get(bill.tenantId) ?? null;
            const message = buildReminderMessage({
              pgName: selectedPg?.name ?? 'PG',
              tenantName: bill.tenantName,
              billingMonth: bill.billingMonth,
              amountPaise: bill.balancePaise,
            });
            const shareUrl = whatsappShareUrl(phone, message);
            return (
              <li key={bill.id}>
                <Card>
                  <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold tracking-tight">{bill.tenantName}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Room {bill.roomNumber} · {bill.bedLabel} · Due{' '}
                        {formatPaise(bill.balancePaise)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleCopy(bill)}
                      >
                        <ClipboardCopy aria-hidden="true" />
                        Copy message
                      </Button>
                      {shareUrl && (
                        <Button asChild size="sm">
                          <a href={shareUrl} target="_blank" rel="noreferrer">
                            <MessageCircle aria-hidden="true" />
                            WhatsApp
                          </a>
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

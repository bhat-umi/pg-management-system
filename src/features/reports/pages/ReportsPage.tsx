import { Download, FileText, Printer } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import type { ExpenseDetails } from '@shared/types/expenses';
import type { TenantDetails } from '@shared/types/billing';
import type { RentBillDetails } from '@shared/types/billing';
import {
  addMonthsToBillingMonth,
  currentBillingMonth,
  formatBillingMonth,
} from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';
import { usePgDetails } from '../hooks/useReports';
import { useTenants } from '@/features/tenants/hooks/useTenants';
import { useBillsForMonth } from '@/features/tenants/hooks/useTenants';
import { usePaymentsForMonth } from '@/features/payments/hooks/usePayments';
import { useExpenses } from '@/features/expenses/hooks/useExpenses';

import { buildMonthlyReport, downloadTextFile, rowsToCsv } from '../hooks/useReports';

export function ReportsPage() {
  const { selectedPgId, selectedPg } = usePg();
  const [month, setMonth] = useState(currentBillingMonth());

  const tenantsQuery = useTenants(selectedPgId, '');
  const billsQuery = useBillsForMonth(selectedPgId, month);
  const paymentsQuery = usePaymentsForMonth(selectedPgId, month);
  const expensesQuery = useExpenses(selectedPgId, month);
  const pgQuery = usePgDetails(selectedPgId);

  const tenants = tenantsQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];
  const expenses = expensesQuery.data ?? [];
  const pg = pgQuery.data ?? null;

  const report = pg ? buildMonthlyReport({ pg, bills, payments, expenses, month }) : null;

  const isLoading =
    tenantsQuery.isLoading ||
    billsQuery.isLoading ||
    paymentsQuery.isLoading ||
    expensesQuery.isLoading ||
    pgQuery.isLoading;

  const loadError =
    tenantsQuery.error ||
    billsQuery.error ||
    paymentsQuery.error ||
    expensesQuery.error ||
    pgQuery.error
      ? normalizeError(
          tenantsQuery.error ||
            billsQuery.error ||
            paymentsQuery.error ||
            expensesQuery.error ||
            pgQuery.error,
        )
      : null;

  const refresh = () => {
    void tenantsQuery.refetch();
    void billsQuery.refetch();
    void paymentsQuery.refetch();
    void expensesQuery.refetch();
    void pgQuery.refetch();
  };

  const exportTenants = () => {
    const headers = [
      'Name',
      'Phone',
      'Email',
      'Room',
      'Bed',
      'Joining date',
      'Deposit',
      'Outstanding',
      'Status',
    ];
    const rows = tenants.map((tenant: TenantDetails) => [
      tenant.fullName,
      tenant.phone,
      tenant.email ?? '',
      tenant.currentAssignment?.roomNumber ?? '',
      tenant.currentAssignment?.bedLabel ?? '',
      tenant.joiningDate,
      tenant.depositReceivedPaise,
      tenant.outstandingPaise,
      tenant.status,
    ]);
    downloadTextFile(`tenants-${month}.csv`, rowsToCsv(headers, rows), 'text/csv');
    toast.success('Tenant CSV downloaded.');
  };

  const exportBills = () => {
    const headers = [
      'Tenant',
      'Month',
      'Room',
      'Bed',
      'Due',
      'Paid',
      'Balance',
      'Status',
      'Due date',
    ];
    const rows = bills.map((bill: RentBillDetails) => [
      bill.tenantName,
      bill.billingMonth,
      bill.roomNumber,
      bill.bedLabel,
      bill.amountDuePaise,
      bill.amountPaidPaise,
      bill.balancePaise,
      bill.status,
      bill.dueDate,
    ]);
    downloadTextFile(`bills-${month}.csv`, rowsToCsv(headers, rows), 'text/csv');
    toast.success('Bills CSV downloaded.');
  };

  const exportPayments = () => {
    const headers = ['Tenant', 'Month', 'Amount', 'Method', 'Paid at', 'Reference', 'Receipt'];
    const rows = payments.map((record) => [
      record.payment.tenantName,
      record.payment.billingMonth,
      record.payment.amountPaise,
      record.payment.method,
      record.payment.paidAt ?? '',
      record.payment.referenceNo ?? '',
      record.receipt?.receiptNumber ?? '',
    ]);
    downloadTextFile(`payments-${month}.csv`, rowsToCsv(headers, rows), 'text/csv');
    toast.success('Payments CSV downloaded.');
  };

  const exportExpenses = () => {
    const headers = ['Date', 'Category', 'Description', 'Vendor', 'Amount', 'Method', 'Status'];
    const rows = expenses.map((expense: ExpenseDetails) => [
      expense.expenseDate,
      expense.category,
      expense.description,
      expense.vendor ?? '',
      expense.amountPaise,
      expense.paymentMethod,
      expense.status,
    ]);
    downloadTextFile(`expenses-${month}.csv`, rowsToCsv(headers, rows), 'text/csv');
    toast.success('Expenses CSV downloaded.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Monthly summary and exports for {selectedPg?.name ?? 'the selected PG'}.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh reports"
            onClick={refresh}
            disabled={isLoading}
          >
            <FileText aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            Print / PDF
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
              onClick={() => setMonth(addMonthsToBillingMonth(month, -1))}
            >
              Previous
            </Button>
            <div className="space-y-1">
              <Label htmlFor="report-month" className="text-xs">
                Month
              </Label>
              <Input
                id="report-month"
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
              onClick={() => setMonth(addMonthsToBillingMonth(month, 1))}
            >
              Next
            </Button>
          </div>
          <span className="text-sm font-medium">{formatBillingMonth(month)}</span>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading report">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load report</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : report ? (
        <>
          <div id="print-report" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Billed', formatPaise(report.billedPaise)],
              ['Collected', formatPaise(report.collectedPaise)],
              ['Due', formatPaise(report.duePaise)],
              ['Expenses', formatPaise(report.expensesPaise)],
              ['Net', formatPaise(report.netPaise)],
              ['Occupancy', `${report.occupancyPercent}%`],
              ['Active tenants', String(report.activeTenants)],
              ['Open complaints', String(report.openComplaints)],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Exports</CardTitle>
              <CardDescription>Download CSV files for the selected month.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={exportTenants}>
                <Download aria-hidden="true" />
                Tenants CSV
              </Button>
              <Button type="button" variant="outline" onClick={exportBills}>
                <Download aria-hidden="true" />
                Bills CSV
              </Button>
              <Button type="button" variant="outline" onClick={exportPayments}>
                <Download aria-hidden="true" />
                Payments CSV
              </Button>
              <Button type="button" variant="outline" onClick={exportExpenses}>
                <Download aria-hidden="true" />
                Expenses CSV
              </Button>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

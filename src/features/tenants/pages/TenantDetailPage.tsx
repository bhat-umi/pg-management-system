import { ArrowLeft, Download, Pencil, ReceiptText, UserX, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { BILL_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '@shared/constants/billing';
import type { PaymentRecord } from '@shared/types/billing';
import { formatBillingMonth, formatDateOnly } from '@shared/utils/date';
import { floorLabel, formatPaise, formatPaiseInput } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { getErrorMessage, normalizeError } from '@/lib/errors';

import { useReceiptDownload } from '@/features/payments/hooks/useReceiptDownload';
import { usePayments } from '@/features/payments/hooks/usePayments';
import { usePg } from '@/features/pg/hooks/usePg';

import { CheckoutForm } from '../components/CheckoutForm';
import { TenantForm } from '../components/TenantForm';
import { useCheckoutTenant, useTenant, useTenantBills, useUpdateTenant } from '../hooks/useTenants';

type Panel = 'view' | 'edit' | 'checkout';

function paymentDate(value: string | null): string {
  if (!value) return '—';
  return formatDateOnly(value.slice(0, 10));
}

export function TenantDetailPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { selectedPgId } = usePg();
  const [panel, setPanel] = useState<Panel>('view');

  const tenantQuery = useTenant(selectedPgId, tenantId ?? null);
  const billsQuery = useTenantBills(selectedPgId, tenantId ?? null);
  const paymentsQuery = usePayments(selectedPgId, { tenantId: tenantId ?? undefined });
  const updateTenant = useUpdateTenant(selectedPgId ?? '');
  const checkoutTenant = useCheckoutTenant(selectedPgId ?? '');
  const downloadReceipt = useReceiptDownload(selectedPgId);

  const tenant = tenantQuery.data;
  const bills = billsQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];
  const loadError = tenantQuery.error ? normalizeError(tenantQuery.error) : null;

  const handleDownload = async (record: PaymentRecord) => {
    try {
      await downloadReceipt(record);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  if (tenantQuery.isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading tenant">
        <div className="h-9 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="h-48 animate-pulse rounded-xl border bg-card" />
      </div>
    );
  }

  if (loadError || !tenant) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertTitle>Could not load this tenant</AlertTitle>
          <AlertDescription>
            {loadError?.message ?? 'This tenant no longer exists.'}
          </AlertDescription>
        </Alert>
        <Button asChild variant="outline">
          <Link to="/app/tenants">
            <ArrowLeft aria-hidden="true" />
            Back to tenants
          </Link>
        </Button>
      </div>
    );
  }

  const isActive = tenant.status === 'active';
  const editError =
    panel === 'edit' && updateTenant.error ? normalizeError(updateTenant.error) : null;
  const checkoutError =
    panel === 'checkout' && checkoutTenant.error ? normalizeError(checkoutTenant.error) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/app/tenants"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to tenants
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{tenant.fullName}</h1>
            <Badge variant={isActive ? 'secondary' : 'outline'}>
              {isActive ? 'Active' : 'Checked out'}
            </Badge>
            {tenant.hasDues && (
              <Badge variant="warning">{formatPaise(tenant.outstandingPaise)} due</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {tenant.phone}
            {tenant.email ? ` · ${tenant.email}` : ''}
          </p>
        </div>
        {isActive && (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                updateTenant.reset();
                checkoutTenant.reset();
                setPanel(panel === 'edit' ? 'view' : 'edit');
              }}
            >
              <Pencil aria-hidden="true" />
              {panel === 'edit' ? 'Close edit' : 'Edit'}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                updateTenant.reset();
                checkoutTenant.reset();
                setPanel(panel === 'checkout' ? 'view' : 'checkout');
              }}
            >
              <UserX aria-hidden="true" />
              {panel === 'checkout' ? 'Close check-out' : 'Check out'}
            </Button>
          </div>
        )}
      </div>

      {panel === 'edit' && isActive && (
        <Card>
          <CardHeader>
            <CardTitle>Edit tenant</CardTitle>
            <CardDescription>Update contact details and the deposit received.</CardDescription>
          </CardHeader>
          <CardContent>
            <TenantForm
              key={`edit-${tenant.id}`}
              mode="edit"
              initialValues={{
                fullName: tenant.fullName,
                phone: tenant.phone,
                email: tenant.email ?? '',
                emergencyContactName: tenant.emergencyContact?.name ?? '',
                emergencyContactPhone: tenant.emergencyContact?.phone ?? '',
                emergencyContactRelation: tenant.emergencyContact?.relation ?? '',
                depositRupees: formatPaiseInput(tenant.depositReceivedPaise),
                bedId: 'edit',
                joiningDate: tenant.joiningDate,
              }}
              isPending={updateTenant.isPending}
              error={editError}
              onSubmit={async (values) => {
                await updateTenant.mutateAsync({ tenantId: tenant.id, input: values });
                setPanel('view');
                toast.success('Tenant details saved.');
              }}
              onCancel={() => {
                setPanel('view');
                updateTenant.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      {panel === 'checkout' && isActive && (
        <Card>
          <CardHeader>
            <CardTitle>Check out tenant</CardTitle>
            <CardDescription>
              The bed becomes vacant. Deposit can pay open rent first, then deductions, then the
              rest is refunded. Each bill payment from deposit gets its own receipt.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CheckoutForm
              key={`checkout-${tenant.id}`}
              tenant={tenant}
              isPending={checkoutTenant.isPending}
              error={checkoutError}
              onSubmit={async (values) => {
                const result = await checkoutTenant.mutateAsync({
                  tenantId: tenant.id,
                  input: values,
                });
                setPanel('view');
                toast.success(
                  `Tenant checked out. Refund: ${formatPaise(result.checkout.refundablePaise)}.`,
                );
              }}
              onCancel={() => {
                setPanel('view');
                checkoutTenant.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tenant details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Joining date</dt>
                <dd className="font-medium">{formatDateOnly(tenant.joiningDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Deposit received</dt>
                <dd className="font-medium">{formatPaise(tenant.depositReceivedPaise)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Outstanding</dt>
                <dd className="font-medium">{formatPaise(tenant.outstandingPaise)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Emergency contact</dt>
                <dd className="font-medium">
                  {tenant.emergencyContact
                    ? `${tenant.emergencyContact.name} · ${tenant.emergencyContact.phone}`
                    : '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Current bed</dt>
                <dd className="font-medium">
                  {tenant.currentAssignment
                    ? `Room ${tenant.currentAssignment.roomNumber} · ${tenant.currentAssignment.bedLabel} · ${floorLabel(tenant.currentAssignment.floorNumber)}`
                    : 'Checked out — bed released'}
                </dd>
              </div>
              {tenant.lastPayment && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Last payment</dt>
                  <dd className="font-medium">
                    {formatPaise(tenant.lastPayment.amountPaise)} ·{' '}
                    {PAYMENT_METHOD_LABELS[tenant.lastPayment.method]} ·{' '}
                    {paymentDate(tenant.lastPayment.paidAt)} ·{' '}
                    {formatBillingMonth(tenant.lastPayment.billingMonth)}
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ReceiptText className="h-4 w-4 text-primary" aria-hidden="true" />
              Bills
            </CardTitle>
          </CardHeader>
          <CardContent>
            {billsQuery.isLoading ? (
              <div className="h-20 animate-pulse rounded-lg bg-muted" />
            ) : billsQuery.error ? (
              <Alert variant="destructive">
                <AlertDescription>{getErrorMessage(billsQuery.error)}</AlertDescription>
              </Alert>
            ) : bills.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bills yet.</p>
            ) : (
              <ul className="space-y-2">
                {bills.map((bill) => (
                  <li key={bill.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {formatBillingMonth(bill.billingMonth)}
                      </span>
                      <Badge
                        variant={
                          bill.status === 'paid'
                            ? 'success'
                            : bill.status === 'partial'
                              ? 'warning'
                              : bill.status === 'unpaid'
                                ? 'destructive'
                                : 'outline'
                        }
                      >
                        {BILL_STATUS_LABELS[bill.status]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Due {formatPaise(bill.amountDuePaise)} · Paid{' '}
                      {formatPaise(bill.amountPaidPaise)} · Balance{' '}
                      <span className="font-medium text-foreground">
                        {formatPaise(bill.balancePaise)}
                      </span>
                    </p>
                    {bill.adjustments.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        {bill.adjustments.map((adjustment) => (
                          <li key={adjustment.id}>
                            {adjustment.label}: {adjustment.amountPaise < 0 ? '−' : '+'}
                            {formatPaise(Math.abs(adjustment.amountPaise))}
                          </li>
                        ))}
                      </ul>
                    )}
                    {(bill.status === 'unpaid' || bill.status === 'partial') && (
                      <Button asChild size="sm" variant="outline" className="mt-2">
                        <Link to={`/app/payments?billId=${bill.id}`}>Record payment</Link>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
            Payment history
          </CardTitle>
        </CardHeader>
        <CardContent>
          {paymentsQuery.isLoading ? (
            <div className="h-20 animate-pulse rounded-lg bg-muted" />
          ) : paymentsQuery.error ? (
            <Alert variant="destructive">
              <AlertDescription>{getErrorMessage(paymentsQuery.error)}</AlertDescription>
            </Alert>
          ) : payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments recorded for this tenant.</p>
          ) : (
            <ul className="divide-y">
              {payments.map((record) => (
                <li
                  key={record.payment.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {formatPaise(record.payment.amountPaise)} ·{' '}
                      {PAYMENT_METHOD_LABELS[record.payment.method]}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatBillingMonth(record.payment.billingMonth)} bill · Paid{' '}
                      {paymentDate(record.payment.paidAt)}
                      {record.receipt ? ` · Receipt ${record.receipt.receiptNumber}` : ''}
                    </p>
                  </div>
                  {record.receipt && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDownload(record)}
                    >
                      <Download aria-hidden="true" />
                      PDF receipt
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

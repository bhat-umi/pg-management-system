import { Download, ReceiptText, RefreshCw, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { PAYMENT_METHOD_LABELS } from '@shared/constants/billing';
import type { PaymentRecord, RecordPaymentResult } from '@shared/types/billing';
import { formatBillingMonth, formatDateOnly } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';

import { getErrorMessage, normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';
import { useOpenBills } from '@/features/tenants/hooks/useTenants';

import { PaymentForm } from '../components/PaymentForm';
import { usePayments, useRecordPayment } from '../hooks/usePayments';
import { useReceiptDownload } from '../hooks/useReceiptDownload';

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50';

function paymentDate(value: string | null): string {
  if (!value) return '—';
  return formatDateOnly(value.slice(0, 10));
}

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const billIdParam = searchParams.get('billId') ?? '';
  const { selectedPgId, selectedPg } = usePg();
  const [selectedBillId, setSelectedBillId] = useState(billIdParam);
  const [lastResult, setLastResult] = useState<RecordPaymentResult | null>(null);

  useEffect(() => {
    setSelectedBillId(billIdParam);
  }, [billIdParam]);

  const openBillsQuery = useOpenBills(selectedPgId);
  const paymentsQuery = usePayments(selectedPgId);
  const recordPayment = useRecordPayment(selectedPgId ?? '');
  const downloadReceipt = useReceiptDownload(selectedPgId);

  const openBills = openBillsQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];
  const activeBill = openBills.find((bill) => bill.id === selectedBillId) ?? null;
  const formError = activeBill && recordPayment.error ? normalizeError(recordPayment.error) : null;
  const missingRequestedBill =
    billIdParam !== '' &&
    selectedBillId === billIdParam &&
    !openBillsQuery.isLoading &&
    !openBillsQuery.error &&
    activeBill === null;

  const handleDownload = async (record: PaymentRecord) => {
    try {
      await downloadReceipt(record);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Record a payment against one bill for {selectedPg?.name ?? 'the selected PG'}. Payments
            above the bill balance are blocked. Each payment gets a PDF receipt.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Refresh payments"
          title="Refresh payments"
          onClick={() => {
            void openBillsQuery.refetch();
            void paymentsQuery.refetch();
          }}
          disabled={openBillsQuery.isFetching || paymentsQuery.isFetching}
        >
          <RefreshCw
            className={
              openBillsQuery.isFetching || paymentsQuery.isFetching ? 'animate-spin' : undefined
            }
            aria-hidden="true"
          />
        </Button>
      </div>

      {lastResult && (
        <Alert variant="success">
          <AlertTitle>Payment recorded · Receipt {lastResult.receipt.receiptNumber}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {formatPaise(lastResult.payment.amountPaise)} received from{' '}
              {lastResult.payment.tenantName} for{' '}
              {formatBillingMonth(lastResult.payment.billingMonth)}.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                void handleDownload({ payment: lastResult.payment, receipt: lastResult.receipt })
              }
            >
              <Download aria-hidden="true" />
              Download PDF receipt
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
            Record a payment
          </CardTitle>
          <CardDescription>Choose one open bill, then enter the amount received.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {openBillsQuery.isLoading ? (
            <div className="h-20 animate-pulse rounded-lg bg-muted" />
          ) : openBillsQuery.error ? (
            <Alert variant="destructive">
              <AlertTitle>Could not load open bills</AlertTitle>
              <AlertDescription>{normalizeError(openBillsQuery.error).message}</AlertDescription>
            </Alert>
          ) : openBills.length === 0 ? (
            <>
              {missingRequestedBill && (
                <Alert variant="warning">
                  <AlertTitle>This bill is not open for payment</AlertTitle>
                  <AlertDescription>
                    It may be paid already, or it is for another month or PG.
                  </AlertDescription>
                </Alert>
              )}
              <p className="text-sm text-muted-foreground">
                No unpaid or partial bills right now. Generate bills on the Bills page first.
              </p>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="payment-bill">Bill</Label>
                <select
                  id="payment-bill"
                  className={SELECT_CLASS}
                  value={activeBill?.id ?? ''}
                  onChange={(event) => {
                    recordPayment.reset();
                    setSelectedBillId(event.target.value);
                  }}
                >
                  <option value="">Choose a bill</option>
                  {openBills.map((bill) => (
                    <option key={bill.id} value={bill.id}>
                      {bill.tenantName} · {formatBillingMonth(bill.billingMonth)} · Room{' '}
                      {bill.roomNumber} {bill.bedLabel} · Balance {formatPaise(bill.balancePaise)}
                    </option>
                  ))}
                </select>
              </div>

              {missingRequestedBill && (
                <Alert variant="warning">
                  <AlertTitle>This bill is not open for payment</AlertTitle>
                  <AlertDescription>Choose another open bill from the list above.</AlertDescription>
                </Alert>
              )}

              {activeBill ? (
                <PaymentForm
                  key={`${activeBill.id}-${activeBill.amountPaidPaise}-${activeBill.balancePaise}`}
                  bill={activeBill}
                  isPending={recordPayment.isPending}
                  error={formError}
                  onSubmit={async (values) => {
                    const result = await recordPayment.mutateAsync({
                      bill: activeBill,
                      input: values,
                    });
                    setLastResult(result);
                    toast.success(`Payment recorded. Receipt ${result.receipt.receiptNumber}.`);
                    if (result.bill.balancePaise === 0) {
                      setSelectedBillId('');
                    }
                  }}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Choose an open bill above to see the payment form.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="h-4 w-4 text-primary" aria-hidden="true" />
            Payment history
          </CardTitle>
          <CardDescription>Latest payments for this PG, with PDF receipt download.</CardDescription>
        </CardHeader>
        <CardContent>
          {paymentsQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted" />
          ) : paymentsQuery.error ? (
            <Alert variant="destructive">
              <AlertTitle>Could not load payment history</AlertTitle>
              <AlertDescription>{normalizeError(paymentsQuery.error).message}</AlertDescription>
            </Alert>
          ) : payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
          ) : (
            <ul className="divide-y" aria-label="Payment history">
              {payments.map((record) => (
                <li
                  key={record.payment.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {record.payment.tenantName} · {formatPaise(record.payment.amountPaise)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatBillingMonth(record.payment.billingMonth)} bill ·{' '}
                      {PAYMENT_METHOD_LABELS[record.payment.method]} · Paid{' '}
                      {paymentDate(record.payment.paidAt)}
                      {record.receipt ? ` · Receipt ${record.receipt.receiptNumber}` : ''}
                      {record.payment.referenceNo ? ` · Ref ${record.payment.referenceNo}` : ''}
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

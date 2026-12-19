import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { MANUAL_PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from '@shared/constants/billing';
import { recordPaymentFormSchema, type RecordPaymentFormInput } from '@shared/schemas/payment';
import type { RentBillDetails } from '@shared/types/billing';
import { formatBillingMonth } from '@shared/utils/date';
import { formatPaise, formatPaiseInput } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface PaymentFormProps {
  bill: RentBillDetails;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: RecordPaymentFormInput) => Promise<void>;
}

const FIELDS = ['amountRupees', 'method', 'referenceNo', 'notes'] as const;
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

export function PaymentForm({ bill, isPending, error, onSubmit }: PaymentFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RecordPaymentFormInput>({
    resolver: zodResolver(recordPaymentFormSchema),
    defaultValues: {
      amountRupees: formatPaiseInput(bill.balancePaise),
      method: 'cash',
      referenceNo: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<RecordPaymentFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: RecordPaymentFormInput) => {
    try {
      await onSubmit(values);
    } catch {
      // The parent shows the mapped error in the alert.
    }
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(submit)(event);
      }}
      noValidate
    >
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Could not record the payment</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-2 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Tenant</p>
          <p className="font-semibold">{bill.tenantName}</p>
          <p className="text-xs text-muted-foreground">
            Room {bill.roomNumber} · {bill.bedLabel}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Bill month</p>
          <p className="font-semibold">{formatBillingMonth(bill.billingMonth)}</p>
          <p className="text-xs text-muted-foreground">Due {bill.dueDate}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Bill balance</p>
          <p className="font-semibold">{formatPaise(bill.balancePaise)}</p>
          <p className="text-xs text-muted-foreground">
            Due {formatPaise(bill.amountDuePaise)} · Paid {formatPaise(bill.amountPaidPaise)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="payment-amount">Amount received (₹)</Label>
          <Input
            id="payment-amount"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={Boolean(errors.amountRupees)}
            aria-describedby={errors.amountRupees ? 'payment-amount-error' : 'payment-amount-hint'}
            {...register('amountRupees')}
          />
          {errors.amountRupees ? (
            <p id="payment-amount-error" className="text-xs font-medium text-destructive">
              {errors.amountRupees.message}
            </p>
          ) : (
            <p id="payment-amount-hint" className="text-xs text-muted-foreground">
              You cannot record more than {formatPaise(bill.balancePaise)}.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="payment-method">Payment method</Label>
          <select
            id="payment-method"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.method)}
            {...register('method')}
          >
            {MANUAL_PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </option>
            ))}
          </select>
          {errors.method && (
            <p className="text-xs font-medium text-destructive">{errors.method.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="payment-reference">Reference number (optional)</Label>
          <Input
            id="payment-reference"
            autoComplete="off"
            placeholder="UPI, cheque, or transfer reference"
            {...register('referenceNo')}
          />
          {errors.referenceNo && (
            <p className="text-xs font-medium text-destructive">{errors.referenceNo.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="payment-notes">Notes (optional)</Label>
          <Input id="payment-notes" autoComplete="off" {...register('notes')} />
          {errors.notes && (
            <p className="text-xs font-medium text-destructive">{errors.notes.message}</p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Recording…' : 'Record payment and make receipt'}
        </Button>
      </div>
    </form>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { REFUND_METHODS } from '@shared/constants/billing';
import { checkoutTenantFormSchema, type CheckoutTenantFormInput } from '@shared/schemas/billing';
import type { TenantDetails } from '@shared/types/billing';
import { currentDateOnly } from '@shared/utils/date';
import { formatPaise, parseRupeesToPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface CheckoutFormProps {
  tenant: TenantDetails;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: CheckoutTenantFormInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = [
  'checkoutDate',
  'rentPaidFromDepositRupees',
  'deductionRupees',
  'deductionNote',
  'refundMethod',
  'refundReference',
] as const;

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

const REFUND_LABELS: Record<(typeof REFUND_METHODS)[number], string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
  other: 'Other',
};

export function CheckoutForm({ tenant, isPending, error, onSubmit, onCancel }: CheckoutFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<CheckoutTenantFormInput>({
    resolver: zodResolver(checkoutTenantFormSchema),
    defaultValues: {
      checkoutDate: currentDateOnly(),
      rentPaidFromDepositRupees: '0',
      deductionRupees: '0',
      deductionNote: '',
      refundMethod: 'cash',
      refundReference: '',
    },
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<CheckoutTenantFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const rentValue = parseRupeesToPaise(watch('rentPaidFromDepositRupees')) ?? 0;
  const deductionValue = parseRupeesToPaise(watch('deductionRupees')) ?? 0;
  const estimatedRefund = Math.max(0, tenant.depositReceivedPaise - rentValue - deductionValue);

  const submit = async (values: CheckoutTenantFormInput) => {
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
          <AlertTitle>Could not check out the tenant</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-2 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Deposit held</p>
          <p className="font-semibold">{formatPaise(tenant.depositReceivedPaise)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Unpaid rent</p>
          <p className="font-semibold">{formatPaise(tenant.outstandingPaise)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Estimated refund</p>
          <p className="font-semibold">{formatPaise(estimatedRefund)}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="checkout-date">Checkout date</Label>
          <Input
            id="checkout-date"
            type="date"
            aria-invalid={Boolean(errors.checkoutDate)}
            {...register('checkoutDate')}
          />
          {errors.checkoutDate && (
            <p className="text-xs font-medium text-destructive">{errors.checkoutDate.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-rent">Rent paid from deposit (₹)</Label>
          <Input
            id="checkout-rent"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={Boolean(errors.rentPaidFromDepositRupees)}
            {...register('rentPaidFromDepositRupees')}
          />
          {errors.rentPaidFromDepositRupees ? (
            <p className="text-xs font-medium text-destructive">
              {errors.rentPaidFromDepositRupees.message}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              This amount is applied to unpaid bills, oldest first.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-deduction">Deduction from deposit (₹)</Label>
          <Input
            id="checkout-deduction"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={Boolean(errors.deductionRupees)}
            {...register('deductionRupees')}
          />
          {errors.deductionRupees && (
            <p className="text-xs font-medium text-destructive">{errors.deductionRupees.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-deduction-note">Deduction note (optional)</Label>
          <Input
            id="checkout-deduction-note"
            autoComplete="off"
            placeholder="For example, damage or cleaning"
            {...register('deductionNote')}
          />
          {errors.deductionNote && (
            <p className="text-xs font-medium text-destructive">{errors.deductionNote.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-refund-method">Refund method</Label>
          <select
            id="checkout-refund-method"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.refundMethod)}
            {...register('refundMethod')}
          >
            {REFUND_METHODS.map((method) => (
              <option key={method} value={method}>
                {REFUND_LABELS[method]}
              </option>
            ))}
          </select>
          {errors.refundMethod && (
            <p className="text-xs font-medium text-destructive">{errors.refundMethod.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-refund-reference">Refund reference (optional)</Label>
          <Input
            id="checkout-refund-reference"
            autoComplete="off"
            placeholder="UPI or cheque reference"
            {...register('refundReference')}
          />
          {errors.refundReference && (
            <p className="text-xs font-medium text-destructive">{errors.refundReference.message}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Checking out…' : 'Confirm check-out'}
        </Button>
      </div>
    </form>
  );
}

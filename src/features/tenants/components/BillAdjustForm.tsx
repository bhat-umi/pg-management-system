import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { adjustRentBillFormSchema, type AdjustRentBillFormInput } from '@shared/schemas/billing';
import type { RentBillDetails } from '@shared/types/billing';
import { formatBillingMonth } from '@shared/utils/date';
import { formatPaise, parseRupeesToPaise } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface BillAdjustFormProps {
  bill: RentBillDetails;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: AdjustRentBillFormInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = ['mode', 'label', 'amountRupees', 'reason'] as const;
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

export function BillAdjustForm({
  bill,
  isPending,
  error,
  onSubmit,
  onCancel,
}: BillAdjustFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<AdjustRentBillFormInput>({
    resolver: zodResolver(adjustRentBillFormSchema),
    defaultValues: {
      mode: 'discount',
      label: '',
      amountRupees: '',
      reason: '',
    },
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<AdjustRentBillFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const amountPaise = parseRupeesToPaise(watch('amountRupees')) ?? 0;
  const mode = watch('mode');
  const estimatedDue = Math.max(
    0,
    bill.amountDuePaise + (mode === 'discount' ? -amountPaise : amountPaise),
  );

  const submit = async (values: AdjustRentBillFormInput) => {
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
          <AlertTitle>Could not adjust the bill</AlertTitle>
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
          <p className="text-xs text-muted-foreground">Paid {formatPaise(bill.amountPaidPaise)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Current due / new due</p>
          <p className="font-semibold">
            {formatPaise(bill.amountDuePaise)} → {formatPaise(estimatedDue)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="adjust-mode">Adjustment type</Label>
          <select id="adjust-mode" className={SELECT_CLASS} {...register('mode')}>
            <option value="discount">Discount (reduce the bill)</option>
            <option value="extra">Extra charge (increase the bill)</option>
          </select>
          {errors.mode && (
            <p className="text-xs font-medium text-destructive">{errors.mode.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="adjust-amount">Amount (₹)</Label>
          <Input
            id="adjust-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="For example, 500"
            aria-invalid={Boolean(errors.amountRupees)}
            {...register('amountRupees')}
          />
          {errors.amountRupees && (
            <p className="text-xs font-medium text-destructive">{errors.amountRupees.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="adjust-label">Label</Label>
          <Input
            id="adjust-label"
            autoComplete="off"
            placeholder="For example, Partial month adjustment"
            aria-invalid={Boolean(errors.label)}
            {...register('label')}
          />
          {errors.label && (
            <p className="text-xs font-medium text-destructive">{errors.label.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="adjust-reason">Reason</Label>
          <Input
            id="adjust-reason"
            autoComplete="off"
            placeholder="Why is this bill changed?"
            aria-invalid={Boolean(errors.reason)}
            {...register('reason')}
          />
          {errors.reason && (
            <p className="text-xs font-medium text-destructive">{errors.reason.message}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Apply adjustment'}
        </Button>
      </div>
    </form>
  );
}

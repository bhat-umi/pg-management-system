import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { EXPENSE_CATEGORIES, EXPENSE_PAYMENT_METHODS } from '@shared/types/expenses';
import { expenseFormSchema, type ExpenseFormInput } from '@shared/schemas/expenses';
import { currentDateOnly } from '@shared/utils/date';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface ExpenseFormProps {
  initialValues?: Partial<ExpenseFormInput>;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: ExpenseFormInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = [
  'category',
  'amountRupees',
  'expenseDate',
  'vendor',
  'description',
  'paymentMethod',
  'referenceNo',
] as const;

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

const CATEGORY_LABELS: Record<(typeof EXPENSE_CATEGORIES)[number], string> = {
  electricity: 'Electricity',
  water: 'Water',
  maintenance: 'Maintenance',
  salary: 'Salary',
  internet: 'Internet',
  supplies: 'Supplies',
  other: 'Other',
};

const METHOD_LABELS: Record<(typeof EXPENSE_PAYMENT_METHODS)[number], string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
  other: 'Other',
};

export function ExpenseForm({
  initialValues,
  isPending,
  error,
  onSubmit,
  onCancel,
}: ExpenseFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ExpenseFormInput>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      category: 'other',
      amountRupees: '',
      expenseDate: currentDateOnly(),
      vendor: '',
      description: '',
      paymentMethod: 'cash',
      referenceNo: '',
      ...initialValues,
    },
  });

  useEffect(() => {
    if (!error?.fieldErrors) return;
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<ExpenseFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: ExpenseFormInput) => {
    try {
      await onSubmit(values);
    } catch {
      // Parent shows the mapped error.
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
          <AlertTitle>Could not save the expense</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="expense-category">Category</Label>
          <select
            id="expense-category"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.category)}
            {...register('category')}
          >
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
          {errors.category && (
            <p className="text-xs font-medium text-destructive">{errors.category.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-amount">Amount (₹)</Label>
          <Input
            id="expense-amount"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={Boolean(errors.amountRupees)}
            {...register('amountRupees')}
          />
          {errors.amountRupees && (
            <p className="text-xs font-medium text-destructive">{errors.amountRupees.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-date">Expense date</Label>
          <Input
            id="expense-date"
            type="date"
            aria-invalid={Boolean(errors.expenseDate)}
            {...register('expenseDate')}
          />
          {errors.expenseDate && (
            <p className="text-xs font-medium text-destructive">{errors.expenseDate.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-vendor">Vendor (optional)</Label>
          <Input
            id="expense-vendor"
            autoComplete="off"
            aria-invalid={Boolean(errors.vendor)}
            {...register('vendor')}
          />
          {errors.vendor && (
            <p className="text-xs font-medium text-destructive">{errors.vendor.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-method">Payment method</Label>
          <select
            id="expense-method"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.paymentMethod)}
            {...register('paymentMethod')}
          >
            {EXPENSE_PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {METHOD_LABELS[method]}
              </option>
            ))}
          </select>
          {errors.paymentMethod && (
            <p className="text-xs font-medium text-destructive">{errors.paymentMethod.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-reference">Reference (optional)</Label>
          <Input
            id="expense-reference"
            autoComplete="off"
            aria-invalid={Boolean(errors.referenceNo)}
            {...register('referenceNo')}
          />
          {errors.referenceNo && (
            <p className="text-xs font-medium text-destructive">{errors.referenceNo.message}</p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="expense-description">Description</Label>
        <Input
          id="expense-description"
          autoComplete="off"
          aria-invalid={Boolean(errors.description)}
          {...register('description')}
        />
        {errors.description && (
          <p className="text-xs font-medium text-destructive">{errors.description.message}</p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Save expense'}
        </Button>
      </div>
    </form>
  );
}

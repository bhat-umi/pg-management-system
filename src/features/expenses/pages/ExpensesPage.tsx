import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { type EXPENSE_CATEGORIES } from '@shared/types/expenses';
import type { ExpenseDetails } from '@shared/types/expenses';
import {
  addMonthsToBillingMonth,
  currentBillingMonth,
  formatBillingMonth,
} from '@shared/utils/date';
import { formatPaise, formatPaiseInput } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { getErrorMessage, normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';
import { usePaymentsForMonth } from '@/features/payments/hooks/usePayments';

import { ExpenseForm } from '../components/ExpenseForm';
import { ExpenseReceiptActions } from '../components/ExpenseReceiptActions';
import {
  useCreateExpense,
  useExpenseReceiptUrl,
  useExpenses,
  useUpdateExpense,
  useUploadExpenseReceipt,
  useVoidExpense,
} from '../hooks/useExpenses';

const CATEGORY_LABELS: Record<(typeof EXPENSE_CATEGORIES)[number], string> = {
  electricity: 'Electricity',
  water: 'Water',
  maintenance: 'Maintenance',
  salary: 'Salary',
  internet: 'Internet',
  supplies: 'Supplies',
  other: 'Other',
};

export function ExpensesPage() {
  const { selectedPgId, selectedPg } = usePg();
  const [month, setMonth] = useState(currentBillingMonth());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ExpenseDetails | null>(null);
  const [busyReceiptId, setBusyReceiptId] = useState<string | null>(null);
  const [receiptLink, setReceiptLink] = useState<{
    expenseId: string;
    fileName: string;
    url: string;
    expiresAt: string;
  } | null>(null);

  const expensesQuery = useExpenses(selectedPgId, month);
  const paymentsQuery = usePaymentsForMonth(selectedPgId, month);
  const createExpense = useCreateExpense(selectedPgId ?? '');
  const updateExpense = useUpdateExpense(selectedPgId ?? '');
  const voidExpense = useVoidExpense(selectedPgId ?? '');
  const uploadReceipt = useUploadExpenseReceipt(selectedPgId ?? '');
  const getReceiptUrl = useExpenseReceiptUrl(selectedPgId ?? '');

  const expenses = expensesQuery.data ?? [];
  const liveExpenses = expenses.filter((item) => item.status === 'active');
  const expenseTotal = liveExpenses.reduce((sum, item) => sum + item.amountPaise, 0);
  const payments = paymentsQuery.data ?? [];
  const collected = payments
    .filter(
      (record) =>
        record.payment.kind === 'payment' &&
        record.payment.status === 'completed' &&
        record.payment.method !== 'deposit_adjustment',
    )
    .reduce((sum, record) => sum + record.payment.amountPaise, 0);
  const net = collected - expenseTotal;
  const loadError = expensesQuery.error ? normalizeError(expensesQuery.error) : null;

  const refresh = () => {
    void expensesQuery.refetch();
    void paymentsQuery.refetch();
  };

  const handleVoid = async (expense: ExpenseDetails) => {
    if (!window.confirm(`Void the expense "${expense.description}"?`)) return;
    try {
      await voidExpense.mutateAsync({
        expenseId: expense.id,
        reason: 'Voided from expenses page.',
      });
      toast.success('Expense voided.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleUploadReceipt = async (expense: ExpenseDetails, file: File) => {
    setBusyReceiptId(expense.id);
    try {
      await uploadReceipt.mutateAsync({ expenseId: expense.id, file });
      setReceiptLink(null);
      toast.success('Receipt saved.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyReceiptId(null);
    }
  };

  const handleViewReceipt = async (expense: ExpenseDetails) => {
    setBusyReceiptId(expense.id);
    try {
      const link = await getReceiptUrl.mutateAsync(expense.id);
      setReceiptLink({ expenseId: expense.id, ...link });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyReceiptId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Expenses</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Operating expenses for {selectedPg?.name ?? 'the selected PG'}. Net is collected rent
            minus expenses for the month.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh expenses"
            onClick={refresh}
            disabled={expensesQuery.isFetching || paymentsQuery.isFetching}
          >
            <RefreshCw
              className={
                expensesQuery.isFetching || paymentsQuery.isFetching ? 'animate-spin' : undefined
              }
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            onClick={() => {
              createExpense.reset();
              updateExpense.reset();
              setEditing(null);
              setShowForm((value) => !value);
            }}
          >
            <Plus aria-hidden="true" />
            Add expense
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
              <Label htmlFor="expense-month" className="text-xs">
                Month
              </Label>
              <Input
                id="expense-month"
                type="month"
                value={month}
                className="w-[10.5rem]"
                onChange={(event) => {
                  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value)) {
                    setMonth(event.target.value);
                    setShowForm(false);
                    setEditing(null);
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

      <div className="grid gap-3 sm:grid-cols-3" aria-label="Expense totals">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Collected rent</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{formatPaise(collected)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Expenses</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {formatPaise(expenseTotal)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Net</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{formatPaise(net)}</p>
          </CardContent>
        </Card>
      </div>

      {receiptLink && (
        <Alert>
          <AlertTitle>Receipt ready · {receiptLink.fileName}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              This private link works for 5 minutes. It expires at{' '}
              {new Date(receiptLink.expiresAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
              .
            </span>
            <div className="flex shrink-0 gap-2">
              <Button asChild size="sm">
                <a href={receiptLink.url} target="_blank" rel="noopener noreferrer">
                  Open receipt
                </a>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setReceiptLink(null)}
              >
                Close
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>{editing ? 'Edit expense' : 'Add expense'}</CardTitle>
            <CardDescription>Record an operating expense for this month.</CardDescription>
          </CardHeader>
          <CardContent>
            <ExpenseForm
              initialValues={
                editing
                  ? {
                      category: editing.category,
                      amountRupees: formatPaiseInput(editing.amountPaise),
                      expenseDate: editing.expenseDate,
                      vendor: editing.vendor ?? '',
                      description: editing.description,
                      paymentMethod: editing.paymentMethod,
                      referenceNo: editing.referenceNo ?? '',
                    }
                  : { expenseDate: `${month}-01` }
              }
              isPending={createExpense.isPending || updateExpense.isPending}
              error={
                editing
                  ? updateExpense.error
                    ? normalizeError(updateExpense.error)
                    : null
                  : createExpense.error
                    ? normalizeError(createExpense.error)
                    : null
              }
              onSubmit={async (values) => {
                if (editing) {
                  await updateExpense.mutateAsync({ expenseId: editing.id, input: values });
                  setEditing(null);
                  setShowForm(false);
                  toast.success('Expense updated.');
                } else {
                  await createExpense.mutateAsync(values);
                  setShowForm(false);
                  toast.success('Expense added.');
                }
              }}
              onCancel={() => {
                setShowForm(false);
                setEditing(null);
                createExpense.reset();
                updateExpense.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      {expensesQuery.isLoading ? (
        <div className="space-y-3" aria-label="Loading expenses">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load expenses</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : expenses.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <h2 className="text-lg font-semibold">No expenses for {formatBillingMonth(month)}</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Add rent, salary, electricity, or other operating costs to see the net for the month.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Expenses">
          {expenses.map((expense) => (
            <li key={expense.id}>
              <Card className={expense.status === 'void' ? 'opacity-60' : undefined}>
                <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold tracking-tight">
                        {CATEGORY_LABELS[expense.category]}
                      </h2>
                      <Badge variant={expense.status === 'active' ? 'secondary' : 'outline'}>
                        {expense.status === 'active' ? 'Active' : 'Void'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm">{expense.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {expense.expenseDate}
                      {expense.vendor ? ` · ${expense.vendor}` : ''}
                      {expense.referenceNo ? ` · Ref ${expense.referenceNo}` : ''}
                      {expense.receiptFileName ? ` · Receipt ${expense.receiptFileName}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <p className="text-base font-semibold">{formatPaise(expense.amountPaise)}</p>
                    {expense.status === 'active' && (
                      <>
                        <ExpenseReceiptActions
                          expense={expense}
                          isBusy={busyReceiptId === expense.id}
                          onUpload={(file) => void handleUploadReceipt(expense, file)}
                          onView={() => void handleViewReceipt(expense)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            updateExpense.reset();
                            createExpense.reset();
                            setEditing(expense);
                            setShowForm(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Void expense"
                          onClick={() => void handleVoid(expense)}
                          disabled={voidExpense.isPending}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

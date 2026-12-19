import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ExpenseFormInput } from '@shared/schemas/expenses';

import { expenseService } from '../services/expenseService.instance';

export function useExpenses(pgId: string | null, billingMonth: string) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'expenses', billingMonth],
    queryFn: () => expenseService.listExpenses(pgId ?? '', billingMonth),
    enabled: Boolean(pgId),
  });
}

function useInvalidatePg(pgId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId] });
  };
}

export function useCreateExpense(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: (input: ExpenseFormInput) => expenseService.createExpense(pgId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateExpense(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ expenseId, input }: { expenseId: string; input: ExpenseFormInput }) =>
      expenseService.updateExpense(pgId, expenseId, input),
    onSuccess: invalidate,
  });
}

export function useVoidExpense(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ expenseId, reason }: { expenseId: string; reason: string }) =>
      expenseService.voidExpense(pgId, expenseId, reason),
    onSuccess: invalidate,
  });
}

export function useUploadExpenseReceipt(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ expenseId, file }: { expenseId: string; file: File }) =>
      expenseService.uploadReceipt(pgId, expenseId, file),
    onSuccess: invalidate,
  });
}

export function useExpenseReceiptUrl(pgId: string) {
  return useMutation({
    mutationFn: (expenseId: string) => expenseService.getReceiptUrl(pgId, expenseId),
  });
}

import { describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import { EXPENSE_RECEIPT_MAX_BYTES } from '@shared/constants/expenses';
import type { ExpenseDetails, ExpenseReceiptUrl } from '@shared/types/expenses';

import { AppError } from '@/lib/errors/app-error';

import type { ExpenseRepository } from '../repositories/expenseRepository.interface';
import { ExpenseService } from './expenseService';

function makeRepository(): ExpenseRepository {
  return {
    listExpenses: vi.fn(),
    createExpense: vi.fn(),
    updateExpense: vi.fn(),
    voidExpense: vi.fn(),
    uploadReceipt: vi.fn(),
    getReceiptUrl: vi.fn(),
  };
}

function makeFile(type: string, size: number, name = 'bill.pdf'): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe('ExpenseService receipts', () => {
  it('uploads a valid receipt through the repository', async () => {
    const repository = makeRepository();
    const expense = { id: 'exp-1' } as ExpenseDetails;
    vi.mocked(repository.uploadReceipt).mockResolvedValue(expense);
    const service = new ExpenseService(repository);
    const file = makeFile('application/pdf', 1024);

    const result = await service.uploadReceipt('pg-1', 'exp-1', file);

    expect(result).toBe(expense);
    const input = vi.mocked(repository.uploadReceipt).mock.calls[0]?.[0];
    expect(input?.pgId).toBe('pg-1');
    expect(input?.expenseId).toBe('exp-1');
    expect(input?.file).toBe(file);
  });

  it('rejects a receipt with an unsupported file type', async () => {
    const repository = makeRepository();
    const service = new ExpenseService(repository);

    await expect(
      service.uploadReceipt('pg-1', 'exp-1', makeFile('text/plain', 100, 'notes.txt')),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
    });
    expect(repository.uploadReceipt).not.toHaveBeenCalled();
  });

  it('rejects an empty or too large receipt', async () => {
    const repository = makeRepository();
    const service = new ExpenseService(repository);

    await expect(
      service.uploadReceipt('pg-1', 'exp-1', makeFile('application/pdf', 0)),
    ).rejects.toBeInstanceOf(AppError);
    await expect(
      service.uploadReceipt(
        'pg-1',
        'exp-1',
        makeFile('application/pdf', EXPENSE_RECEIPT_MAX_BYTES + 1),
      ),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
    });
    expect(repository.uploadReceipt).not.toHaveBeenCalled();
  });

  it('returns a short-lived receipt URL from the repository', async () => {
    const repository = makeRepository();
    const link: ExpenseReceiptUrl = {
      url: 'https://example.test/signed',
      expiresAt: '2026-12-19T10:05:00.000Z',
      fileName: 'bill.pdf',
    };
    vi.mocked(repository.getReceiptUrl).mockResolvedValue(link);
    const service = new ExpenseService(repository);

    await expect(service.getReceiptUrl('pg-1', 'exp-1')).resolves.toEqual(link);
    expect(repository.getReceiptUrl).toHaveBeenCalledWith({
      pgId: 'pg-1',
      expenseId: 'exp-1',
    });
  });
});

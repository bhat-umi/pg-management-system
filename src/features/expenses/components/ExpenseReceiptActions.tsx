import { Eye, Loader2, Upload } from 'lucide-react';
import { useRef } from 'react';

import type { ExpenseDetails } from '@shared/types/expenses';

import { Button } from '@/components/ui/button';

const RECEIPT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';

interface ExpenseReceiptActionsProps {
  expense: ExpenseDetails;
  isBusy: boolean;
  onUpload: (file: File) => void;
  onView: () => void;
}

export function ExpenseReceiptActions({
  expense,
  isBusy,
  onUpload,
  onView,
}: ExpenseReceiptActionsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasReceipt = Boolean(expense.receiptStoragePath);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={RECEIPT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onUpload(file);
        }}
      />
      {hasReceipt && (
        <Button type="button" variant="outline" size="sm" onClick={onView} disabled={isBusy}>
          {isBusy ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
          View receipt
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => inputRef.current?.click()}
        disabled={isBusy}
      >
        {isBusy ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Upload aria-hidden="true" />
        )}
        {hasReceipt ? 'Replace receipt' : 'Add receipt'}
      </Button>
    </>
  );
}

import { describe, expect, it } from 'vitest';

import { makePayment, makeReceipt } from '@/test/fixtures';

import { buildReceiptPdf, receiptPdfFileName } from './receiptPdf';

describe('receipt PDF builder', () => {
  it('builds a valid one-page PDF with receipt details', () => {
    const receipt = makeReceipt({ tenantName: 'Aarav (A) Sharma', amountPaise: 750_000 });
    const payment = makePayment({ amountPaise: 750_000, method: 'upi', referenceNo: 'UPI9001' });

    const bytes = buildReceiptPdf({
      receipt,
      payment,
      pgName: 'Sunrise PG',
      pgAddress: '14, 3rd Cross, Indiranagar, Bengaluru',
      pgContact: '+919876500001',
    });
    const text = new TextDecoder().decode(bytes);

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);
    expect(text).toContain('RENT PAYMENT RECEIPT');
    expect(text).toContain('R-202612-000001');
    expect(text).toContain('Aarav \\(A\\) Sharma');
    expect(text).toContain('Rs. 7,500');
    expect(text).toContain('Sunrise PG');
    expect(text).toContain('UPI9001');
    expect(text).toContain('/Root 1 0 R');
  });

  it('uses the receipt file name with a pdf extension', () => {
    expect(receiptPdfFileName(makeReceipt())).toBe('R-202612-000001.pdf');
    expect(receiptPdfFileName(makeReceipt({ fileName: 'receipt' }))).toBe('receipt.pdf');
    expect(receiptPdfFileName(makeReceipt({ fileName: null, receiptNumber: 'R-1' }))).toBe(
      'R-1.pdf',
    );
  });
});

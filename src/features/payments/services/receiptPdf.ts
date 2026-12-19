import { PAYMENT_METHOD_LABELS } from '@shared/constants/billing';
import type { PaymentDetails, ReceiptDetails } from '@shared/types/billing';
import { formatBillingMonth, formatDateOnly } from '@shared/utils/date';
import { formatPaise } from '@shared/utils/pg';

export interface ReceiptPdfInput {
  receipt: ReceiptDetails;
  payment: PaymentDetails;
  pgName: string;
  pgAddress: string;
  pgContact: string;
}

export function receiptPdfFileName(receipt: ReceiptDetails): string {
  const base = receipt.fileName?.trim() || `${receipt.receiptNumber || 'receipt'}.pdf`;
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function ascii(value: string): string {
  return value
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function paidDateLabel(value: string | null): string {
  if (!value) return '—';
  return formatDateOnly(value.slice(0, 10));
}

export function buildReceiptPdf(input: ReceiptPdfInput): Uint8Array {
  const { receipt, payment } = input;
  const lines: { text: string; size: number }[] = [
    { text: 'RENT PAYMENT RECEIPT', size: 20 },
    { text: `Receipt number: ${receipt.receiptNumber || receipt.id}`, size: 11 },
    { text: `Payment date: ${paidDateLabel(payment.paidAt)}`, size: 11 },
    { text: '', size: 6 },
    { text: `PG: ${input.pgName}`, size: 12 },
    { text: ascii(input.pgAddress), size: 10 },
    { text: `Contact: ${input.pgContact}`, size: 10 },
    { text: '', size: 6 },
    { text: `Tenant: ${receipt.tenantName}`, size: 12 },
    { text: `Billing month: ${formatBillingMonth(receipt.billingMonth)}`, size: 11 },
    { text: `Amount received: ${formatPaise(receipt.amountPaise)}`, size: 14 },
    { text: `Payment method: ${PAYMENT_METHOD_LABELS[payment.method]}`, size: 11 },
    { text: `Reference: ${payment.referenceNo ?? '—'}`, size: 11 },
    { text: `Notes: ${payment.notes ?? '—'}`, size: 11 },
    { text: '', size: 6 },
    { text: 'This is a computer-generated receipt.', size: 9 },
  ];

  let y = 790;
  const commands: string[] = [];
  for (const line of lines) {
    if (line.text !== '') {
      commands.push(
        `BT /F1 ${line.size} Tf 50 ${y} Td (${line.text.includes('\\(') ? line.text : ascii(line.text)}) Tj ET`,
      );
    }
    y -= Math.max(16, line.size + 6);
  }
  const content = commands.join('\n');
  const contentLength = new TextEncoder().encode(content).length;

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${contentLength} >>\nstream\n${content}\nendstream`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

export function downloadReceiptPdf(input: ReceiptPdfInput): void {
  const bytes = buildReceiptPdf(input);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = receiptPdfFileName(input.receipt);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

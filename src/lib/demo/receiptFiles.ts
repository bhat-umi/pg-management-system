interface DemoReceiptFile {
  url: string;
  fileName: string;
  contentType: string;
}

const files = new Map<string, DemoReceiptFile>();

export function putDemoReceiptFile(
  storagePath: string,
  file: File,
  fileName: string,
): DemoReceiptFile {
  const url =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : '';
  const entry = { url, fileName, contentType: file.type };
  files.set(storagePath, entry);
  return entry;
}

export function getDemoReceiptFile(storagePath: string): DemoReceiptFile | null {
  return files.get(storagePath) ?? null;
}

export function removeDemoReceiptFile(storagePath: string): void {
  const existing = files.get(storagePath);
  if (existing?.url && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(existing.url);
  }
  files.delete(storagePath);
}

export function clearDemoReceiptFiles(): void {
  for (const entry of files.values()) {
    if (entry.url && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(entry.url);
    }
  }
  files.clear();
}

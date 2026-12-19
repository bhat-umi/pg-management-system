import { PG_LIMITS } from '../constants/pg';

export function floorIdFor(floorNumber: number): string {
  return `f${floorNumber}`;
}

export function floorLabel(floorNumber: number): string {
  return floorNumber === 0 ? 'Ground Floor' : `Floor ${floorNumber}`;
}

export function bedIdFor(roomId: string, position: number): string {
  return `${roomId}_b${position}`;
}

export function bedLabel(position: number): string {
  return `Bed ${position}`;
}

export function normalizeRoomNumberDisplay(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizeRoomNumberKey(value: string): string {
  return normalizeRoomNumberDisplay(value).toLowerCase();
}

export function roomNumberUniqueKey(normalizedRoomNumber: string): string {
  return `roomNumber:${normalizedRoomNumber}`;
}

export function parseRupeesToPaise(value: string): number | null {
  const trimmed = value.trim();
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const rupees = Number(match[1]);
  const paisePart = (match[2] ?? '').padEnd(2, '0');
  const paise = rupees * 100 + Number(paisePart === '' ? '0' : paisePart);

  return Number.isSafeInteger(paise) ? paise : null;
}

export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  const hasPaise = paise % 100 !== 0;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatPaiseInput(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const remainder = paise % 100;
  return remainder === 0 ? String(rupees) : `${rupees}.${String(remainder).padStart(2, '0')}`;
}

export function parseReminderDaysInput(value: string): number[] | null {
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }

  const parts = trimmed.split(',').map((part) => part.trim());
  if (parts.some((part) => !/^\d{1,2}$/.test(part))) {
    return null;
  }

  const numbers = parts.map(Number);
  if (numbers.some((number) => number < 0 || number > PG_LIMITS.maxReminderDaysBefore)) {
    return null;
  }

  const unique = Array.from(new Set(numbers)).sort((left, right) => left - right);
  return unique.length <= PG_LIMITS.maxReminderDays ? unique : null;
}

export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

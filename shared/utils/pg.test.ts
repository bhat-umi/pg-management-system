import { describe, expect, it } from 'vitest';

import { parsePgSettingsForm } from '../schemas/pg';
import {
  bedIdFor,
  bedLabel,
  floorIdFor,
  floorLabel,
  formatPaise,
  formatPaiseInput,
  isValidTimezone,
  normalizeRoomNumberDisplay,
  normalizeRoomNumberKey,
  parseReminderDaysInput,
  parseRupeesToPaise,
  roomNumberUniqueKey,
} from './pg';

describe('PG floor and bed helpers', () => {
  it('uses a zero-based floor ID and labels floor 0 as Ground Floor', () => {
    expect(floorIdFor(0)).toBe('f0');
    expect(floorIdFor(3)).toBe('f3');
    expect(floorLabel(0)).toBe('Ground Floor');
    expect(floorLabel(3)).toBe('Floor 3');
  });

  it('builds bed IDs and labels from the room ID and position', () => {
    expect(bedIdFor('room-1', 2)).toBe('room-1_b2');
    expect(bedLabel(2)).toBe('Bed 2');
  });
});

describe('room number helpers', () => {
  it('collapses spaces for display and lowercases for the unique key', () => {
    expect(normalizeRoomNumberDisplay('  A   2  ')).toBe('A 2');
    expect(normalizeRoomNumberKey('  A   2  ')).toBe('a 2');
    expect(roomNumberUniqueKey('a 2')).toBe('roomNumber:a 2');
  });
});

describe('money helpers', () => {
  it('converts rupee strings to whole paise without floating point math', () => {
    expect(parseRupeesToPaise('6500')).toBe(650_000);
    expect(parseRupeesToPaise('6500.5')).toBe(650_050);
    expect(parseRupeesToPaise(' 6500.50 ')).toBe(650_050);
    expect(parseRupeesToPaise('0')).toBe(0);
  });

  it('rejects values that are not valid rupee amounts', () => {
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('12.345')).toBeNull();
    expect(parseRupeesToPaise('-10')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
  });

  it('formats paise for input fields and display', () => {
    expect(formatPaiseInput(650_000)).toBe('6500');
    expect(formatPaiseInput(650_050)).toBe('6500.50');
    expect(formatPaise(650_000)).toContain('6,500');
    expect(formatPaise(650_000)).not.toContain('.00');
  });
});

describe('reminder and timezone helpers', () => {
  it('parses reminder days from a comma-separated list and sorts unique values', () => {
    expect(parseReminderDaysInput('3, 1, 0')).toEqual([0, 1, 3]);
    expect(parseReminderDaysInput('2, 2, 5')).toEqual([2, 5]);
  });

  it('rejects an empty or invalid reminder days list', () => {
    expect(parseReminderDaysInput('')).toBeNull();
    expect(parseReminderDaysInput('3, x')).toBeNull();
    expect(parseReminderDaysInput('31')).toBeNull();
    expect(parseReminderDaysInput('0,1,2,3,4,5,6,7,8,9,10')).toBeNull();
  });

  it('parses the settings form into callable settings', () => {
    expect(
      parsePgSettingsForm({
        timezone: ' Asia/Kolkata ',
        rentDueDay: 7,
        remindersEnabled: true,
        reminderDaysBeforeInput: '5, 2, 0',
      }),
    ).toEqual({
      timezone: 'Asia/Kolkata',
      rentDueDay: 7,
      remindersEnabled: true,
      reminderDaysBefore: [0, 2, 5],
    });
  });

  it('checks IANA timezone names', () => {
    expect(isValidTimezone('Asia/Kolkata')).toBe(true);
    expect(isValidTimezone('Not/AZone')).toBe(false);
  });
});

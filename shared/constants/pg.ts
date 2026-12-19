export const ROOM_TYPES = [1, 2, 3, 4] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export const PG_LIMITS = {
  minFloors: 1,
  maxFloors: 50,
  minRoomType: 1,
  maxRoomType: 4,
  maxRoomNumberLength: 20,
  minRentPerBedPaise: 1,
  maxRentPerBedPaise: 100_000_000,
  maxReminderDays: 10,
  maxReminderDaysBefore: 30,
  reminderDaysBeforeDefault: [3, 1, 0],
} as const;

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_COUNTRY = 'India';
export const DEFAULT_RENT_DUE_DAY = 5;

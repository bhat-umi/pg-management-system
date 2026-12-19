export const PG_STATUSES = ['active', 'archived'] as const;

export type PgStatus = (typeof PG_STATUSES)[number];

export interface Address {
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface PgSettings {
  timezone: string;
  currency: 'INR';
  rentDueDay: number;
  remindersEnabled: boolean;
  reminderDaysBefore: number[];
}

export interface PgCounts {
  totalFloors: number;
  totalRooms: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  activeTenants: number;
  tenantsWithDues: number;
  outstandingRentPaise: number;
  openComplaints: number;
}

export interface PgSummary {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  status: PgStatus;
  floorCount: number;
  createdAt: string | null;
}

export interface PgDetails extends PgSummary {
  address: Address;
  contactNumber: string;
  settings: PgSettings;
  counts: PgCounts;
  updatedAt: string | null;
}

export interface FloorDetails {
  id: string;
  pgId: string;
  floorNumber: number;
  label: string;
  roomCount: number;
  bedCount: number;
  occupiedBeds: number;
  vacantBeds: number;
}

export interface RoomDetails {
  id: string;
  pgId: string;
  floorId: string;
  floorNumber: number;
  roomNumber: string;
  roomNumberNormalized: string;
  roomType: number;
  rentPerBedPaise: number;
  bedCount: number;
  occupiedBeds: number;
  vacantBeds: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface BedDetails {
  id: string;
  pgId: string;
  floorId: string;
  floorNumber: number;
  roomId: string;
  roomNumber: string;
  position: number;
  label: string;
  status: 'vacant' | 'occupied';
  currentTenantId: string | null;
  currentTenantName: string | null;
}

export interface CreatePgResult {
  pg: PgDetails;
}

export type UpdatePgResult = CreatePgResult;
export type UpdateFloorCountResult = CreatePgResult;
export type UpdatePgSettingsResult = CreatePgResult;

export interface CreateRoomResult {
  room: RoomDetails;
}

export type UpdateRoomResult = CreateRoomResult;

export interface DeleteRoomResult {
  roomId: string;
}

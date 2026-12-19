import type {
  BedDetails,
  CreateRoomResult,
  DeleteRoomResult,
  FloorDetails,
  RoomDetails,
  UpdateRoomResult,
} from '@shared/types/pg';

export interface CreateRoomCommand {
  pgId: string;
  floorId: string;
  roomNumber: string;
  roomType: number;
  rentPerBedPaise: number;
  idempotencyKey: string;
}

export interface UpdateRoomCommand {
  pgId: string;
  roomId: string;
  roomNumber: string;
  roomType: number;
  rentPerBedPaise: number;
}

export interface DeleteRoomCommand {
  pgId: string;
  roomId: string;
}

export interface RoomRepository {
  listFloors(pgId: string): Promise<FloorDetails[]>;
  listRoomsByFloor(pgId: string, floorId: string): Promise<RoomDetails[]>;
  listBedsByFloor(pgId: string, floorId: string): Promise<BedDetails[]>;
  listVacantBeds(pgId: string): Promise<BedDetails[]>;
  createRoom(input: CreateRoomCommand): Promise<CreateRoomResult>;
  updateRoom(input: UpdateRoomCommand): Promise<UpdateRoomResult>;
  deleteRoom(input: DeleteRoomCommand): Promise<DeleteRoomResult>;
}

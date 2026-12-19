import { describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@shared/constants/errors';
import type {
  BedDetails,
  CreateRoomResult,
  DeleteRoomResult,
  FloorDetails,
  RoomDetails,
  UpdateRoomResult,
} from '@shared/types/pg';

import { makeBed, makeFloor, makeRoom } from '@/test/fixtures';

import type {
  CreateRoomCommand,
  DeleteRoomCommand,
  RoomRepository,
  UpdateRoomCommand,
} from '../repositories/roomRepository.interface';
import { RoomService } from './roomService';

interface FakeRoomRepository extends RoomRepository {
  listFloors: ReturnType<typeof vi.fn<(pgId: string) => Promise<FloorDetails[]>>>;
  listRoomsByFloor: ReturnType<
    typeof vi.fn<(pgId: string, floorId: string) => Promise<RoomDetails[]>>
  >;
  listBedsByFloor: ReturnType<
    typeof vi.fn<(pgId: string, floorId: string) => Promise<BedDetails[]>>
  >;
  listVacantBeds: ReturnType<typeof vi.fn<(pgId: string) => Promise<BedDetails[]>>>;
  createRoom: ReturnType<typeof vi.fn<(input: CreateRoomCommand) => Promise<CreateRoomResult>>>;
  updateRoom: ReturnType<typeof vi.fn<(input: UpdateRoomCommand) => Promise<UpdateRoomResult>>>;
  deleteRoom: ReturnType<typeof vi.fn<(input: DeleteRoomCommand) => Promise<DeleteRoomResult>>>;
}

function makeRepository(): FakeRoomRepository {
  return {
    listFloors: vi.fn(async () => []),
    listRoomsByFloor: vi.fn(async () => []),
    listBedsByFloor: vi.fn(async () => []),
    listVacantBeds: vi.fn(async () => []),
    createRoom: vi.fn(async () => ({ room: makeRoom() })),
    updateRoom: vi.fn(async () => ({ room: makeRoom() })),
    deleteRoom: vi.fn(async (input: DeleteRoomCommand) => ({ roomId: input.roomId })),
  };
}

const IDEMPOTENCY_KEY = '33333333-3333-4333-8333-333333333333';

describe('RoomService', () => {
  it('sorts floors by floor number', async () => {
    const repository = makeRepository();
    repository.listFloors.mockResolvedValueOnce([
      makeFloor({ id: 'f1', floorNumber: 1, label: 'Floor 1' }),
      makeFloor({ id: 'f0', floorNumber: 0, label: 'Ground Floor' }),
    ]);
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    const result = await service.listFloors('pg-1');
    expect(result.map((floor) => floor.id)).toEqual(['f0', 'f1']);
  });

  it('sorts rooms by room number and beds by position', async () => {
    const repository = makeRepository();
    repository.listRoomsByFloor.mockResolvedValueOnce([
      makeRoom({ id: 'room-b', roomNumber: '102' }),
      makeRoom({ id: 'room-a', roomNumber: '101' }),
    ]);
    repository.listBedsByFloor.mockResolvedValueOnce([
      makeBed({ id: 'room-a_b2', roomId: 'room-a', position: 2 }),
      makeBed({ id: 'room-a_b1', roomId: 'room-a', position: 1 }),
    ]);
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    const rooms = await service.listRoomsByFloor('pg-1', 'f0');
    const beds = await service.listBedsByFloor('pg-1', 'f0');

    expect(rooms.map((room) => room.roomNumber)).toEqual(['101', '102']);
    expect(beds.map((bed) => bed.id)).toEqual(['room-a_b1', 'room-a_b2']);
  });

  it('rejects an invalid floor ID before reading rooms', async () => {
    const repository = makeRepository();
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    await expect(service.listRoomsByFloor('pg-1', 'floor-1')).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { floorId: expect.any(String) },
    });
    expect(repository.listRoomsByFloor).not.toHaveBeenCalled();
  });

  it('normalizes the room number and converts rent to paise on create', async () => {
    const repository = makeRepository();
    const room = makeRoom({ id: 'room-new', roomNumber: 'A 2', roomType: 2 });
    repository.createRoom.mockResolvedValueOnce({ room });
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    const result = await service.createRoom('pg-1', {
      floorId: 'f1',
      roomNumber: '  A   2  ',
      roomType: 2,
      rentRupees: '6500.50',
    });

    expect(repository.createRoom).toHaveBeenCalledWith({
      pgId: 'pg-1',
      floorId: 'f1',
      roomNumber: 'A 2',
      roomType: 2,
      rentPerBedPaise: 650_050,
      idempotencyKey: IDEMPOTENCY_KEY,
    });
    expect(result).toEqual(room);
  });

  it('rejects invalid rent and unsafe room numbers before calling the backend', async () => {
    const repository = makeRepository();
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    await expect(
      service.createRoom('pg-1', {
        floorId: 'f0',
        roomNumber: '101',
        roomType: 1,
        rentRupees: '0',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { rentRupees: expect.any(String) },
    });

    await expect(
      service.createRoom('pg-1', {
        floorId: 'f0',
        roomNumber: 'A/2',
        roomType: 1,
        rentRupees: '6500',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
      fieldErrors: { roomNumber: expect.any(String) },
    });

    expect(repository.createRoom).not.toHaveBeenCalled();
  });

  it('converts rent to paise and passes the room ID on update', async () => {
    const repository = makeRepository();
    const room = makeRoom({ id: 'room-1', rentPerBedPaise: 700_000 });
    repository.updateRoom.mockResolvedValueOnce({ room });
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    await service.updateRoom('pg-1', 'room-1', {
      roomNumber: ' 101 ',
      roomType: 3,
      rentRupees: '7000',
    });

    expect(repository.updateRoom).toHaveBeenCalledWith({
      pgId: 'pg-1',
      roomId: 'room-1',
      roomNumber: '101',
      roomType: 3,
      rentPerBedPaise: 700_000,
    });
  });

  it('deletes a room only with a valid PG ID and room ID', async () => {
    const repository = makeRepository();
    const service = new RoomService(repository, () => IDEMPOTENCY_KEY);

    await expect(service.deleteRoom('pg-1', 'room-1')).resolves.toEqual({ roomId: 'room-1' });
    expect(repository.deleteRoom).toHaveBeenCalledWith({ pgId: 'pg-1', roomId: 'room-1' });

    await expect(service.deleteRoom('pg-1', '')).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
    });
    expect(repository.deleteRoom).toHaveBeenCalledTimes(1);
  });
});

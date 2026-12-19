import { ERROR_CODES } from '@shared/constants/errors';
import {
  createRoomCallableSchema,
  createRoomFormSchema,
  deleteRoomCallableSchema,
  updateRoomCallableSchema,
  updateRoomFormSchema,
  type CreateRoomFormInput,
  type UpdateRoomFormInput,
} from '@shared/schemas/pg';
import type { BedDetails, DeleteRoomResult, FloorDetails, RoomDetails } from '@shared/types/pg';
import { normalizeRoomNumberDisplay, parseRupeesToPaise } from '@shared/utils/pg';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { AppError } from '@/lib/errors/app-error';
import { normalizeError } from '@/lib/errors/normalizeError';

import type { RoomRepository } from '../repositories/roomRepository.interface';

function validationError(fieldErrors: Record<string, string>): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'Check the highlighted fields and try again.', {
    fieldErrors,
  });
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function compareRoomNumbers(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

export class RoomService {
  constructor(
    private readonly repository: RoomRepository,
    private readonly createIdempotencyKey: () => string = defaultIdempotencyKey,
  ) {}

  async listFloors(pgId: string): Promise<FloorDetails[]> {
    const parsed = deleteRoomCallableSchema.pick({ pgId: true }).safeParse({ pgId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const floors = await this.repository.listFloors(parsed.data.pgId);
      return [...floors].sort((left, right) => left.floorNumber - right.floorNumber);
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async listRoomsByFloor(pgId: string, floorId: string): Promise<RoomDetails[]> {
    const parsed = createRoomCallableSchema
      .pick({ pgId: true, floorId: true })
      .safeParse({ pgId, floorId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const rooms = await this.repository.listRoomsByFloor(parsed.data.pgId, parsed.data.floorId);
      return [...rooms].sort((left, right) =>
        compareRoomNumbers(left.roomNumber, right.roomNumber),
      );
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async listBedsByFloor(pgId: string, floorId: string): Promise<BedDetails[]> {
    const parsed = createRoomCallableSchema
      .pick({ pgId: true, floorId: true })
      .safeParse({ pgId, floorId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const beds = await this.repository.listBedsByFloor(parsed.data.pgId, parsed.data.floorId);
      return [...beds].sort(
        (left, right) => left.roomId.localeCompare(right.roomId) || left.position - right.position,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async listVacantBeds(pgId: string): Promise<BedDetails[]> {
    const parsed = deleteRoomCallableSchema.pick({ pgId: true }).safeParse({ pgId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const beds = await this.repository.listVacantBeds(parsed.data.pgId);
      return [...beds].sort(
        (left, right) =>
          left.roomNumber.localeCompare(right.roomNumber, undefined, { numeric: true }) ||
          left.position - right.position,
      );
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async createRoom(pgId: string, input: CreateRoomFormInput): Promise<RoomDetails> {
    const form = createRoomFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }

    const rentPerBedPaise = parseRupeesToPaise(form.data.rentRupees);
    const parsed = createRoomCallableSchema.safeParse({
      pgId,
      floorId: form.data.floorId,
      roomNumber: normalizeRoomNumberDisplay(form.data.roomNumber),
      roomType: form.data.roomType,
      rentPerBedPaise: rentPerBedPaise ?? 0,
      idempotencyKey: this.createIdempotencyKey(),
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const result = await this.repository.createRoom(parsed.data);
      return result.room;
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async updateRoom(pgId: string, roomId: string, input: UpdateRoomFormInput): Promise<RoomDetails> {
    const form = updateRoomFormSchema.safeParse(input);
    if (!form.success) {
      throw validationError(zodFieldErrors(form.error));
    }

    const rentPerBedPaise = parseRupeesToPaise(form.data.rentRupees);
    const parsed = updateRoomCallableSchema.safeParse({
      pgId,
      roomId,
      roomNumber: normalizeRoomNumberDisplay(form.data.roomNumber),
      roomType: form.data.roomType,
      rentPerBedPaise: rentPerBedPaise ?? 0,
    });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      const result = await this.repository.updateRoom(parsed.data);
      return result.room;
    } catch (error) {
      throw normalizeError(error);
    }
  }

  async deleteRoom(pgId: string, roomId: string): Promise<DeleteRoomResult> {
    const parsed = deleteRoomCallableSchema.safeParse({ pgId, roomId });
    if (!parsed.success) {
      throw validationError(zodFieldErrors(parsed.error));
    }

    try {
      return await this.repository.deleteRoom(parsed.data);
    } catch (error) {
      throw normalizeError(error);
    }
  }
}

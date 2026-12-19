import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CreateRoomFormInput, UpdateRoomFormInput } from '@shared/schemas/pg';

import { roomService } from '../services/roomService.instance';

function floorsKey(pgId: string) {
  return ['pg', pgId, 'floors'] as const;
}

function roomsKey(pgId: string, floorId: string) {
  return ['pg', pgId, 'rooms', floorId] as const;
}

function bedsKey(pgId: string, floorId: string) {
  return ['pg', pgId, 'beds', floorId] as const;
}

export function vacantBedsKey(pgId: string) {
  return ['pg', pgId, 'vacantBeds'] as const;
}

export function useVacantBeds(pgId: string | null) {
  return useQuery({
    queryKey: vacantBedsKey(pgId ?? 'none'),
    queryFn: () => roomService.listVacantBeds(pgId ?? ''),
    enabled: Boolean(pgId),
  });
}

export function useFloors(pgId: string | null) {
  return useQuery({
    queryKey: floorsKey(pgId ?? 'none'),
    queryFn: () => roomService.listFloors(pgId ?? ''),
    enabled: Boolean(pgId),
  });
}

export function useRoomsByFloor(pgId: string | null, floorId: string | null) {
  return useQuery({
    queryKey: roomsKey(pgId ?? 'none', floorId ?? 'none'),
    queryFn: () => roomService.listRoomsByFloor(pgId ?? '', floorId ?? ''),
    enabled: Boolean(pgId && floorId),
  });
}

export function useBedsByFloor(pgId: string | null, floorId: string | null) {
  return useQuery({
    queryKey: bedsKey(pgId ?? 'none', floorId ?? 'none'),
    queryFn: () => roomService.listBedsByFloor(pgId ?? '', floorId ?? ''),
    enabled: Boolean(pgId && floorId),
  });
}

function useInvalidateRooms(pgId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId, 'rooms'] });
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId, 'beds'] });
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId, 'floors'] });
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId, 'details'] });
    void queryClient.invalidateQueries({ queryKey: ['owner', 'pgs'] });
  };
}

export function useCreateRoom(pgId: string) {
  const invalidate = useInvalidateRooms(pgId);
  return useMutation({
    mutationFn: (input: CreateRoomFormInput) => roomService.createRoom(pgId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateRoom(pgId: string) {
  const invalidate = useInvalidateRooms(pgId);
  return useMutation({
    mutationFn: ({ roomId, input }: { roomId: string; input: UpdateRoomFormInput }) =>
      roomService.updateRoom(pgId, roomId, input),
    onSuccess: invalidate,
  });
}

export function useDeleteRoom(pgId: string) {
  const invalidate = useInvalidateRooms(pgId);
  return useMutation({
    mutationFn: (roomId: string) => roomService.deleteRoom(pgId, roomId),
    onSuccess: invalidate,
  });
}

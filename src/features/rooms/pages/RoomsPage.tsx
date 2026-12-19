import { BedDouble, Layers, Loader2, Minus, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { PG_LIMITS } from '@shared/constants/pg';
import type { BedDetails, FloorDetails, RoomDetails } from '@shared/types/pg';
import { floorIdFor, formatPaise, formatPaiseInput } from '@shared/utils/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { getErrorMessage, normalizeError } from '@/lib/errors';
import type { AppError } from '@/lib/errors/app-error';
import { cn } from '@/lib/utils';

import { usePg } from '@/features/pg/hooks/usePg';
import { usePgDetails, useUpdateFloorCount } from '@/features/pg/hooks/usePgMutations';
import { RoomForm } from '../components/RoomForm';
import {
  useBedsByFloor,
  useCreateRoom,
  useDeleteRoom,
  useFloors,
  useRoomsByFloor,
  useUpdateRoom,
} from '../hooks/useRooms';

type FormState = { mode: 'create'; floorId: string } | { mode: 'edit'; room: RoomDetails };

function roomInitialValues(room: RoomDetails) {
  return {
    floorId: room.floorId,
    roomNumber: room.roomNumber,
    roomType: room.roomType,
    rentRupees: formatPaiseInput(room.rentPerBedPaise),
  };
}

function groupBedsByRoom(beds: BedDetails[]): Map<string, BedDetails[]> {
  const map = new Map<string, BedDetails[]>();
  for (const bed of beds) {
    const current = map.get(bed.roomId);
    if (current) {
      current.push(bed);
    } else {
      map.set(bed.roomId, [bed]);
    }
  }
  for (const roomBeds of map.values()) {
    roomBeds.sort((left, right) => left.position - right.position);
  }
  return map;
}

function RoomsWorkspace({ pgId }: { pgId: string }) {
  const { selectedPg } = usePg();
  const pgDetailsQuery = usePgDetails(pgId);
  const floorsQuery = useFloors(pgId);
  const updateFloorCount = useUpdateFloorCount();

  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState | null>(null);

  const floors = useMemo<FloorDetails[]>(() => floorsQuery.data ?? [], [floorsQuery.data]);

  useEffect(() => {
    if (floors.length === 0) {
      setSelectedFloorId(null);
      return;
    }

    setSelectedFloorId((current) =>
      current && floors.some((floor) => floor.id === current) ? current : (floors[0]?.id ?? null),
    );
  }, [floors]);

  const activeFloorId =
    selectedFloorId && floors.some((floor) => floor.id === selectedFloorId)
      ? selectedFloorId
      : (floors[0]?.id ?? null);
  const activeFloor = floors.find((floor) => floor.id === activeFloorId) ?? null;

  const roomsQuery = useRoomsByFloor(pgId, activeFloorId);
  const bedsQuery = useBedsByFloor(pgId, activeFloorId);
  const createRoom = useCreateRoom(pgId);
  const updateRoom = useUpdateRoom(pgId);
  const deleteRoom = useDeleteRoom(pgId);

  const rooms = useMemo<RoomDetails[]>(() => roomsQuery.data ?? [], [roomsQuery.data]);
  const bedsByRoom = useMemo(() => groupBedsByRoom(bedsQuery.data ?? []), [bedsQuery.data]);

  const counts = pgDetailsQuery.data?.counts ?? null;
  const floorCount = pgDetailsQuery.data?.floorCount ?? selectedPg?.floorCount ?? floors.length;
  const topFloor = floors[floors.length - 1] ?? null;
  const floorActionPending = updateFloorCount.isPending;
  const floorButtonsDisabled =
    floorActionPending || floorsQuery.isFetching || pgDetailsQuery.isFetching;
  const rowActionPending =
    createRoom.isPending || updateRoom.isPending || deleteRoom.isPending || floorActionPending;

  const formError: AppError | null =
    formState?.mode === 'edit'
      ? updateRoom.error
        ? normalizeError(updateRoom.error)
        : null
      : createRoom.error
        ? normalizeError(createRoom.error)
        : null;
  const formPending = formState?.mode === 'edit' ? updateRoom.isPending : createRoom.isPending;

  const refreshAll = () => {
    void floorsQuery.refetch();
    void roomsQuery.refetch();
    void bedsQuery.refetch();
    void pgDetailsQuery.refetch();
  };

  const openCreateForm = () => {
    if (!activeFloorId) {
      return;
    }
    createRoom.reset();
    updateRoom.reset();
    setFormState({ mode: 'create', floorId: activeFloorId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditForm = (room: RoomDetails) => {
    createRoom.reset();
    updateRoom.reset();
    setFormState({ mode: 'edit', room });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeForm = () => {
    setFormState(null);
    createRoom.reset();
    updateRoom.reset();
  };

  const handleFormSubmit = async (values: ReturnType<typeof roomInitialValues>) => {
    if (!formState) {
      return;
    }

    if (formState.mode === 'edit') {
      const room = await updateRoom.mutateAsync({ roomId: formState.room.id, input: values });
      setFormState(null);
      toast.success(`Room ${room.roomNumber} updated.`);
      return;
    }

    const room = await createRoom.mutateAsync(values);
    setFormState(null);
    setSelectedFloorId(values.floorId);
    toast.success(`Room ${room.roomNumber} added.`);
  };

  const handleDeleteRoom = async (room: RoomDetails, occupied: boolean) => {
    if (occupied) {
      toast.error('Move or check out the tenants on the occupied beds first.');
      return;
    }

    const confirmed = window.confirm(
      `Delete room ${room.roomNumber} and its ${room.bedCount} vacant ${room.bedCount === 1 ? 'bed' : 'beds'}? This cannot be undone.`,
    );
    if (!confirmed) {
      return;
    }

    try {
      await deleteRoom.mutateAsync(room.id);
      if (formState?.mode === 'edit' && formState.room.id === room.id) {
        closeForm();
      }
      toast.success(`Room ${room.roomNumber} deleted.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleFloorDelta = async (delta: 1 | -1) => {
    const nextCount = floorCount + delta;
    if (nextCount < PG_LIMITS.minFloors || nextCount > PG_LIMITS.maxFloors) {
      return;
    }

    try {
      await updateFloorCount.mutateAsync({ pgId, floorCount: nextCount });
      if (delta === 1) {
        setSelectedFloorId(floorIdFor(nextCount - 1));
        toast.success('Floor added.');
      } else {
        toast.success('Top floor removed.');
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const loading = floorsQuery.isLoading;
  const floorError = floorsQuery.error ? normalizeError(floorsQuery.error) : null;
  const contentError =
    roomsQuery.error || bedsQuery.error
      ? normalizeError(roomsQuery.error ?? bedsQuery.error)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Rooms &amp; beds</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Add rooms on each floor. Each room creates its beds from the room type.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh rooms"
            title="Refresh rooms"
            onClick={refreshAll}
            disabled={floorsQuery.isFetching || roomsQuery.isFetching || bedsQuery.isFetching}
          >
            <RefreshCw
              className={
                floorsQuery.isFetching || roomsQuery.isFetching || bedsQuery.isFetching
                  ? 'animate-spin'
                  : undefined
              }
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            onClick={openCreateForm}
            disabled={!activeFloorId || rowActionPending}
          >
            <Plus aria-hidden="true" />
            Add room
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="PG room summary">
        {[
          {
            label: 'Floors',
            value: String(floorCount),
          },
          {
            label: 'Rooms',
            value: counts ? String(counts.totalRooms) : '—',
          },
          {
            label: 'Total beds',
            value: counts ? String(counts.totalBeds) : '—',
          },
          {
            label: 'Vacant beds',
            value: counts ? String(counts.vacantBeds) : '—',
          },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium">Building floors</p>
              <p className="text-xs text-muted-foreground">
                {floorCount} {floorCount === 1 ? 'floor' : 'floors'} · Floor 0 is the Ground Floor.
                You can remove only an empty top floor.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleFloorDelta(1)}
              disabled={floorButtonsDisabled || floorCount >= PG_LIMITS.maxFloors}
            >
              {floorActionPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Plus aria-hidden="true" />
              )}
              Add floor
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleFloorDelta(-1)}
              disabled={
                floorButtonsDisabled ||
                floorCount <= PG_LIMITS.minFloors ||
                !topFloor ||
                topFloor.roomCount > 0
              }
              title={
                topFloor && topFloor.roomCount > 0
                  ? 'Remove the rooms on the top floor first'
                  : 'Remove the top floor'
              }
            >
              <Minus aria-hidden="true" />
              Remove top floor
            </Button>
          </div>
        </CardContent>
      </Card>

      {formState && (
        <Card>
          <CardHeader>
            <CardTitle>{formState.mode === 'edit' ? 'Edit room' : 'Add a room'}</CardTitle>
            <CardDescription>
              {formState.mode === 'edit'
                ? 'Rent changes apply to bills generated after this change.'
                : 'The room type sets the number of beds created for the room.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RoomForm
              key={
                formState.mode === 'edit'
                  ? `edit-${formState.room.id}`
                  : `create-${formState.floorId}`
              }
              mode={formState.mode}
              floors={floors}
              initialFloorId={formState.mode === 'create' ? formState.floorId : undefined}
              initialValues={
                formState.mode === 'edit' ? roomInitialValues(formState.room) : undefined
              }
              isPending={formPending}
              error={formError}
              onSubmit={handleFormSubmit}
              onCancel={closeForm}
            />
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Loading rooms">
          <div className="h-11 w-64 animate-pulse rounded-lg bg-muted" />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-40 animate-pulse rounded-xl border bg-card" />
            ))}
          </div>
        </div>
      ) : floorError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load floors</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{floorError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refreshAll}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : floors.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Layers className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No floors yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Add the first floor before you add rooms.
            </p>
            <Button
              type="button"
              className="mt-5"
              onClick={() => void handleFloorDelta(1)}
              disabled={rowActionPending}
            >
              <Plus aria-hidden="true" />
              Add first floor
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div role="tablist" aria-label="Floors" className="flex gap-2 overflow-x-auto pb-1">
            {floors.map((floor) => {
              const active = floor.id === activeFloorId;
              return (
                <button
                  key={floor.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedFloorId(floor.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                    active
                      ? 'border-primary bg-accent text-accent-foreground shadow-sm'
                      : 'bg-card hover:bg-accent/50',
                  )}
                >
                  <span className="font-medium">{floor.label}</span>
                  <span className="rounded-full bg-background/70 px-1.5 py-0.5 text-xs text-muted-foreground">
                    {floor.roomCount}
                  </span>
                </button>
              );
            })}
          </div>

          {contentError && (
            <Alert variant="destructive">
              <AlertTitle>Could not load rooms on this floor</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{contentError.message}</span>
                <Button type="button" variant="outline" size="sm" onClick={refreshAll}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {activeFloor && roomsQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading rooms">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-40 animate-pulse rounded-xl border bg-card" />
              ))}
            </div>
          ) : rooms.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <BedDouble className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-semibold">
                  No rooms on {activeFloor?.label ?? 'this floor'}
                </h2>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Add a room and choose how many beds it has. Beds are created automatically.
                </p>
                <Button
                  type="button"
                  className="mt-5"
                  onClick={openCreateForm}
                  disabled={!activeFloorId || rowActionPending}
                >
                  <Plus aria-hidden="true" />
                  Add first room
                </Button>
              </CardContent>
            </Card>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Rooms">
              {rooms.map((room) => {
                const roomBeds = bedsByRoom.get(room.id) ?? [];
                const roomOccupied =
                  room.occupiedBeds > 0 || roomBeds.some((bed) => bed.status === 'occupied');

                return (
                  <li key={room.id}>
                    <Card>
                      <CardContent className="space-y-4 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-lg font-semibold tracking-tight">
                                Room {room.roomNumber}
                              </h2>
                              <Badge variant="secondary">{room.roomType}-sharing</Badge>
                              {roomOccupied && <Badge variant="warning">Occupied</Badge>}
                            </div>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {formatPaise(room.rentPerBedPaise)} per bed / month
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              aria-label={`Edit room ${room.roomNumber}`}
                              title="Edit room"
                              onClick={() => openEditForm(room)}
                              disabled={rowActionPending}
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Delete room ${room.roomNumber}`}
                              title={
                                roomOccupied
                                  ? 'Move or check out the tenants on the occupied beds first'
                                  : 'Delete room'
                              }
                              onClick={() => void handleDeleteRoom(room, roomOccupied)}
                              disabled={rowActionPending || roomOccupied}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                            <span>Beds</span>
                            <span>
                              {room.vacantBeds} vacant · {room.occupiedBeds} occupied
                            </span>
                          </div>
                          <ul className="flex flex-wrap gap-1.5">
                            {roomBeds.length > 0
                              ? roomBeds.map((bed) => (
                                  <li key={bed.id}>
                                    <span
                                      className={cn(
                                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                                        bed.status === 'occupied'
                                          ? 'border-warning/50 bg-warning/10 text-amber-900 dark:text-amber-200'
                                          : 'bg-muted/40 text-muted-foreground',
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'h-1.5 w-1.5 rounded-full',
                                          bed.status === 'occupied'
                                            ? 'bg-warning'
                                            : 'bg-success/70',
                                        )}
                                        aria-hidden="true"
                                      />
                                      {bed.label}
                                      {bed.status === 'occupied' ? ' · Occupied' : ''}
                                    </span>
                                  </li>
                                ))
                              : Array.from({ length: room.bedCount }, (_, index) => (
                                  <li key={`bed-${index + 1}`}>
                                    <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                                      <span
                                        className="h-1.5 w-1.5 rounded-full bg-success/70"
                                        aria-hidden="true"
                                      />
                                      Bed {index + 1}
                                    </span>
                                  </li>
                                ))}
                          </ul>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export function RoomsPage() {
  const { selectedPgId } = usePg();
  if (!selectedPgId) {
    return null;
  }
  return <RoomsWorkspace key={selectedPgId} pgId={selectedPgId} />;
}

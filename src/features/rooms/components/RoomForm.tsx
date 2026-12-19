import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { ROOM_TYPES } from '@shared/constants/pg';
import { createRoomFormSchema, type CreateRoomFormInput } from '@shared/schemas/pg';
import type { FloorDetails } from '@shared/types/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface RoomFormProps {
  mode: 'create' | 'edit';
  floors: FloorDetails[];
  initialFloorId?: string;
  initialValues?: CreateRoomFormInput;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: CreateRoomFormInput) => Promise<void>;
  onCancel: () => void;
}

const FORM_FIELDS = ['floorId', 'roomNumber', 'roomType', 'rentRupees'] as const;
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

export function RoomForm({
  mode,
  floors,
  initialFloorId,
  initialValues,
  isPending,
  error,
  onSubmit,
  onCancel,
}: RoomFormProps) {
  const editing = mode === 'edit';
  const defaultValues: CreateRoomFormInput = initialValues ?? {
    floorId: initialFloorId ?? floors[0]?.id ?? 'f0',
    roomNumber: '',
    roomType: 1,
    rentRupees: '',
  };

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateRoomFormInput>({
    resolver: zodResolver(createRoomFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FORM_FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<CreateRoomFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: CreateRoomFormInput) => {
    try {
      await onSubmit(values);
    } catch {
      // The parent shows the mapped server error in the alert below.
    }
  };

  const editingFloor = floors.find((floor) => floor.id === defaultValues.floorId);

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(submit)(event);
      }}
      noValidate
    >
      {error && (
        <Alert variant="destructive">
          <AlertTitle>{editing ? 'Could not save the room' : 'Could not add the room'}</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="room-floor">Floor</Label>
          {editing ? (
            <>
              <input type="hidden" {...register('floorId')} />
              <p
                id="room-floor"
                className="flex h-10 items-center rounded-md border bg-muted/40 px-3 text-sm"
              >
                {editingFloor?.label ?? 'Current floor'}
              </p>
              <p className="text-xs text-muted-foreground">A room cannot move to another floor.</p>
            </>
          ) : (
            <select
              id="room-floor"
              className={SELECT_CLASS}
              aria-invalid={Boolean(errors.floorId)}
              {...register('floorId')}
            >
              {floors.map((floor) => (
                <option key={floor.id} value={floor.id}>
                  {floor.label}
                </option>
              ))}
            </select>
          )}
          {errors.floorId && (
            <p className="text-xs font-medium text-destructive">{errors.floorId.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="room-number">Room number</Label>
          <Input
            id="room-number"
            autoComplete="off"
            placeholder="For example, 101 or A-2"
            aria-invalid={Boolean(errors.roomNumber)}
            aria-describedby={errors.roomNumber ? 'room-number-error' : 'room-number-hint'}
            {...register('roomNumber')}
          />
          {errors.roomNumber ? (
            <p id="room-number-error" className="text-xs font-medium text-destructive">
              {errors.roomNumber.message}
            </p>
          ) : (
            <p id="room-number-hint" className="text-xs text-muted-foreground">
              Room numbers are unique within this PG.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="room-type">Room type</Label>
          <select
            id="room-type"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.roomType)}
            {...register('roomType', { valueAsNumber: true })}
          >
            {ROOM_TYPES.map((type) => (
              <option key={type} value={type}>
                {type} {type === 1 ? 'bed' : 'beds'} ({type}-sharing)
              </option>
            ))}
          </select>
          {errors.roomType && (
            <p className="text-xs font-medium text-destructive">{errors.roomType.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="room-rent">Rent per bed (₹)</Label>
          <Input
            id="room-rent"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="6500"
            aria-invalid={Boolean(errors.rentRupees)}
            aria-describedby={errors.rentRupees ? 'room-rent-error' : 'room-rent-hint'}
            {...register('rentRupees')}
          />
          {errors.rentRupees ? (
            <p id="room-rent-error" className="text-xs font-medium text-destructive">
              {errors.rentRupees.message}
            </p>
          ) : (
            <p id="room-rent-hint" className="text-xs text-muted-foreground">
              Monthly rent for one bed, in rupees.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : editing ? 'Save changes' : 'Add room'}
        </Button>
      </div>
    </form>
  );
}

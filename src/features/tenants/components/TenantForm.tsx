import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { createTenantFormSchema, type CreateTenantFormInput } from '@shared/schemas/billing';
import type { BedDetails } from '@shared/types/pg';
import { currentDateOnly } from '@shared/utils/date';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface TenantFormProps {
  mode: 'create' | 'edit';
  vacantBeds?: BedDetails[];
  initialValues?: Partial<CreateTenantFormInput>;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: CreateTenantFormInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = [
  'fullName',
  'phone',
  'email',
  'emergencyContactName',
  'emergencyContactPhone',
  'emergencyContactRelation',
  'depositRupees',
  'bedId',
  'joiningDate',
] as const;

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

export function TenantForm({
  mode,
  vacantBeds = [],
  initialValues,
  isPending,
  error,
  onSubmit,
  onCancel,
}: TenantFormProps) {
  const editing = mode === 'edit';
  const defaultValues: CreateTenantFormInput = {
    fullName: '',
    phone: '',
    email: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    depositRupees: '0',
    bedId: editing ? 'edit' : (vacantBeds[0]?.id ?? ''),
    joiningDate: currentDateOnly(),
    ...initialValues,
    ...(editing ? { bedId: 'edit' } : {}),
  };

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateTenantFormInput>({
    resolver: zodResolver(createTenantFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<CreateTenantFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: CreateTenantFormInput) => {
    try {
      await onSubmit(values);
    } catch {
      // The parent shows the mapped error in the alert.
    }
  };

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
          <AlertTitle>
            {editing ? 'Could not save the tenant' : 'Could not add the tenant'}
          </AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="tenant-full-name">Full name</Label>
          <Input
            id="tenant-full-name"
            autoComplete="off"
            placeholder="For example, Aarav Sharma"
            aria-invalid={Boolean(errors.fullName)}
            {...register('fullName')}
          />
          {errors.fullName && (
            <p className="text-xs font-medium text-destructive">{errors.fullName.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="tenant-phone">Phone (with country code)</Label>
          <Input
            id="tenant-phone"
            type="tel"
            autoComplete="off"
            placeholder="+919876543210"
            aria-invalid={Boolean(errors.phone)}
            {...register('phone')}
          />
          {errors.phone && (
            <p className="text-xs font-medium text-destructive">{errors.phone.message}</p>
          )}
        </div>

        {!editing && (
          <>
            <div className="space-y-2">
              <Label htmlFor="tenant-bed">Bed</Label>
              <select
                id="tenant-bed"
                className={SELECT_CLASS}
                aria-invalid={Boolean(errors.bedId)}
                disabled={vacantBeds.length === 0}
                {...register('bedId')}
              >
                {vacantBeds.length === 0 ? (
                  <option value="">No vacant beds</option>
                ) : (
                  vacantBeds.map((bed) => (
                    <option key={bed.id} value={bed.id}>
                      Room {bed.roomNumber} · {bed.label}
                    </option>
                  ))
                )}
              </select>
              {errors.bedId ? (
                <p className="text-xs font-medium text-destructive">{errors.bedId.message}</p>
              ) : vacantBeds.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No vacant beds. Add rooms or check out a tenant first.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Only vacant beds are shown. The rent comes from the room.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="tenant-joining-date">Joining date</Label>
              <Input
                id="tenant-joining-date"
                type="date"
                aria-invalid={Boolean(errors.joiningDate)}
                {...register('joiningDate')}
              />
              {errors.joiningDate && (
                <p className="text-xs font-medium text-destructive">{errors.joiningDate.message}</p>
              )}
            </div>
          </>
        )}

        <div className="space-y-2">
          <Label htmlFor="tenant-email">Email (optional)</Label>
          <Input
            id="tenant-email"
            type="email"
            autoComplete="off"
            placeholder="tenant@example.com"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs font-medium text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="tenant-deposit">Deposit received (₹)</Label>
          <Input
            id="tenant-deposit"
            inputMode="decimal"
            autoComplete="off"
            placeholder="10000"
            aria-invalid={Boolean(errors.depositRupees)}
            {...register('depositRupees')}
          />
          {errors.depositRupees && (
            <p className="text-xs font-medium text-destructive">{errors.depositRupees.message}</p>
          )}
        </div>
      </div>

      <fieldset className="space-y-3 rounded-lg border p-4">
        <legend className="px-1 text-sm font-medium">Emergency contact (optional)</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="tenant-emergency-name">Name</Label>
            <Input
              id="tenant-emergency-name"
              autoComplete="off"
              aria-invalid={Boolean(errors.emergencyContactName)}
              {...register('emergencyContactName')}
            />
            {errors.emergencyContactName && (
              <p className="text-xs font-medium text-destructive">
                {errors.emergencyContactName.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tenant-emergency-phone">Phone</Label>
            <Input
              id="tenant-emergency-phone"
              type="tel"
              autoComplete="off"
              placeholder="+919876543210"
              aria-invalid={Boolean(errors.emergencyContactPhone)}
              {...register('emergencyContactPhone')}
            />
            {errors.emergencyContactPhone && (
              <p className="text-xs font-medium text-destructive">
                {errors.emergencyContactPhone.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tenant-emergency-relation">Relation</Label>
            <Input
              id="tenant-emergency-relation"
              autoComplete="off"
              placeholder="Father, spouse, friend"
              {...register('emergencyContactRelation')}
            />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending || (!editing && vacantBeds.length === 0)}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : editing ? 'Save changes' : 'Add tenant'}
        </Button>
      </div>
    </form>
  );
}

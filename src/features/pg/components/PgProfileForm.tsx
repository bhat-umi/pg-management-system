import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { updatePgFormSchema, type UpdatePgFormInput } from '@shared/schemas/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface PgProfileFormProps {
  initialValues: UpdatePgFormInput;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: UpdatePgFormInput) => Promise<void>;
}

const FORM_FIELDS = ['name', 'contactNumber'] as const;

export function PgProfileForm({ initialValues, isPending, error, onSubmit }: PgProfileFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<UpdatePgFormInput>({
    resolver: zodResolver(updatePgFormSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FORM_FIELDS as readonly string[]).includes(field) || field.startsWith('address.')) {
        setError(field as FieldPath<UpdatePgFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: UpdatePgFormInput) => {
    try {
      await onSubmit(values);
    } catch {
      // The page shows the mapped server error in the alert below.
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
          <AlertTitle>Could not save the PG profile</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="settings-pg-name">PG name</Label>
          <Input
            id="settings-pg-name"
            autoComplete="organization"
            aria-invalid={Boolean(errors.name)}
            {...register('name')}
          />
          {errors.name && (
            <p className="text-xs font-medium text-destructive">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-pg-contact">Contact number</Label>
          <Input
            id="settings-pg-contact"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+919876543210"
            aria-invalid={Boolean(errors.contactNumber)}
            {...register('contactNumber')}
          />
          {errors.contactNumber && (
            <p className="text-xs font-medium text-destructive">{errors.contactNumber.message}</p>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="settings-address-line1">Address line 1</Label>
          <Input
            id="settings-address-line1"
            autoComplete="address-line1"
            aria-invalid={Boolean(errors.address?.line1)}
            {...register('address.line1')}
          />
          {errors.address?.line1 && (
            <p className="text-xs font-medium text-destructive">{errors.address.line1.message}</p>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="settings-address-line2">Address line 2 (optional)</Label>
          <Input
            id="settings-address-line2"
            autoComplete="address-line2"
            aria-invalid={Boolean(errors.address?.line2)}
            {...register('address.line2')}
          />
          {errors.address?.line2 && (
            <p className="text-xs font-medium text-destructive">{errors.address.line2.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-city">City</Label>
          <Input
            id="settings-city"
            autoComplete="address-level2"
            aria-invalid={Boolean(errors.address?.city)}
            {...register('address.city')}
          />
          {errors.address?.city && (
            <p className="text-xs font-medium text-destructive">{errors.address.city.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-state">State</Label>
          <Input
            id="settings-state"
            autoComplete="address-level1"
            aria-invalid={Boolean(errors.address?.state)}
            {...register('address.state')}
          />
          {errors.address?.state && (
            <p className="text-xs font-medium text-destructive">{errors.address.state.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-pincode">PIN code</Label>
          <Input
            id="settings-pincode"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            aria-invalid={Boolean(errors.address?.pincode)}
            {...register('address.pincode')}
          />
          {errors.address?.pincode && (
            <p className="text-xs font-medium text-destructive">{errors.address.pincode.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-country">Country</Label>
          <Input
            id="settings-country"
            autoComplete="country-name"
            aria-invalid={Boolean(errors.address?.country)}
            {...register('address.country')}
          />
          {errors.address?.country && (
            <p className="text-xs font-medium text-destructive">{errors.address.country.message}</p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Save profile'}
        </Button>
      </div>
    </form>
  );
}

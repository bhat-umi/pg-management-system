import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { createOwnerSchema, type CreateOwnerInput } from '@shared/schemas/auth';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface OwnerFormProps {
  mode: 'create' | 'edit';
  initialValues?: CreateOwnerInput;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: CreateOwnerInput) => Promise<void>;
  onCancel: () => void;
}

const EMPTY_VALUES: CreateOwnerInput = { displayName: '', email: '', phone: '' };

export function OwnerForm({
  mode,
  initialValues = EMPTY_VALUES,
  isPending,
  error,
  onSubmit,
  onCancel,
}: OwnerFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateOwnerInput>({
    resolver: zodResolver(createOwnerSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (field === 'displayName' || field === 'email' || field === 'phone') {
        setError(field, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: CreateOwnerInput) => {
    try {
      await onSubmit(values);
    } catch {
      // The parent shows the mapped server error in the alert below.
    }
  };

  const isEdit = mode === 'edit';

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
            {isEdit ? 'Could not save the owner' : 'Could not create the owner'}
          </AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="owner-name">Full name</Label>
          <Input
            id="owner-name"
            autoComplete="name"
            placeholder="For example, Asha Rao"
            aria-invalid={Boolean(errors.displayName)}
            aria-describedby={errors.displayName ? 'owner-name-error' : undefined}
            {...register('displayName')}
          />
          {errors.displayName && (
            <p id="owner-name-error" className="text-xs font-medium text-destructive">
              {errors.displayName.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="owner-email">Email</Label>
          <Input
            id="owner-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="owner@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'owner-email-error' : 'owner-email-hint'}
            {...register('email')}
          />
          {errors.email ? (
            <p id="owner-email-error" className="text-xs font-medium text-destructive">
              {errors.email.message}
            </p>
          ) : (
            <p id="owner-email-hint" className="text-xs text-muted-foreground">
              The owner signs in with this email.
            </p>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2 sm:max-w-sm">
          <Label htmlFor="owner-phone">Phone (optional)</Label>
          <Input
            id="owner-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+919876543210"
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'owner-phone-error' : 'owner-phone-hint'}
            {...register('phone')}
          />
          {errors.phone ? (
            <p id="owner-phone-error" className="text-xs font-medium text-destructive">
              {errors.phone.message}
            </p>
          ) : (
            <p id="owner-phone-hint" className="text-xs text-muted-foreground">
              Include the country code. Leave blank if you do not have it.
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
          {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create owner'}
        </Button>
      </div>
    </form>
  );
}

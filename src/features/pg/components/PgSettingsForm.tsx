import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { pgSettingsFormSchema, type PgSettingsFormInput } from '@shared/schemas/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface PgSettingsFormProps {
  initialValues: PgSettingsFormInput;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: PgSettingsFormInput) => Promise<void>;
}

const RENT_DUE_DAYS = Array.from({ length: 28 }, (_, index) => index + 1);
const FORM_FIELDS = [
  'timezone',
  'rentDueDay',
  'remindersEnabled',
  'reminderDaysBeforeInput',
] as const;
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

export function PgSettingsForm({ initialValues, isPending, error, onSubmit }: PgSettingsFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PgSettingsFormInput>({
    resolver: zodResolver(pgSettingsFormSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FORM_FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<PgSettingsFormInput>, { type: 'server', message });
      } else if (field === 'settings.reminderDaysBefore') {
        setError('reminderDaysBeforeInput', { type: 'server', message });
      } else if (field.startsWith('settings.')) {
        const nested = field.slice('settings.'.length);
        if ((FORM_FIELDS as readonly string[]).includes(nested)) {
          setError(nested as FieldPath<PgSettingsFormInput>, { type: 'server', message });
        }
      }
    }
  }, [error, setError]);

  const submit = async (values: PgSettingsFormInput) => {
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
          <AlertTitle>Could not save PG settings</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="settings-timezone">Timezone</Label>
          <Input
            id="settings-timezone"
            autoComplete="off"
            placeholder="Asia/Kolkata"
            aria-invalid={Boolean(errors.timezone)}
            aria-describedby="settings-timezone-hint"
            {...register('timezone')}
          />
          {errors.timezone ? (
            <p className="text-xs font-medium text-destructive">{errors.timezone.message}</p>
          ) : (
            <p id="settings-timezone-hint" className="text-xs text-muted-foreground">
              Use an IANA timezone name, for example Asia/Kolkata.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-due-day">Rent due day</Label>
          <select
            id="settings-due-day"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.rentDueDay)}
            aria-describedby="settings-due-day-hint"
            {...register('rentDueDay', { valueAsNumber: true })}
          >
            {RENT_DUE_DAYS.map((day) => (
              <option key={day} value={day}>
                Day {day} of each month
              </option>
            ))}
          </select>
          {errors.rentDueDay ? (
            <p className="text-xs font-medium text-destructive">{errors.rentDueDay.message}</p>
          ) : (
            <p id="settings-due-day-hint" className="text-xs text-muted-foreground">
              Use a day from 1 to 28 so every month has that date.
            </p>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-4">
            <input
              id="settings-reminders-enabled"
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
              {...register('remindersEnabled')}
            />
            <div className="space-y-1">
              <Label htmlFor="settings-reminders-enabled">Rent reminders</Label>
              <p className="text-xs text-muted-foreground">
                Turn reminders on to use the reminder window below for due bills.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2 sm:col-span-2 sm:max-w-md">
          <Label htmlFor="settings-reminder-days">Reminder days before due date</Label>
          <Input
            id="settings-reminder-days"
            autoComplete="off"
            placeholder="3, 1, 0"
            aria-invalid={Boolean(errors.reminderDaysBeforeInput)}
            aria-describedby="settings-reminder-days-hint"
            {...register('reminderDaysBeforeInput')}
          />
          {errors.reminderDaysBeforeInput ? (
            <p className="text-xs font-medium text-destructive">
              {errors.reminderDaysBeforeInput.message}
            </p>
          ) : (
            <p id="settings-reminder-days-hint" className="text-xs text-muted-foreground">
              Use up to 10 days from 0 to 30, separated by commas. 0 means the due date.
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Save settings'}
        </Button>
      </div>
    </form>
  );
}

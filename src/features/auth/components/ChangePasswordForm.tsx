import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { PASSWORD_POLICY_MESSAGE } from '@shared/constants/auth';
import {
  changeInitialPasswordFormSchema,
  type ChangeInitialPasswordFormValues,
} from '@shared/schemas/auth';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useChangeInitialPassword } from '../hooks/useChangeInitialPassword';

type PasswordField = 'currentPassword' | 'newPassword' | 'confirmPassword';

export function ChangePasswordForm() {
  const { changePassword, isPending, error } = useChangeInitialPassword();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ChangeInitialPasswordFormValues>({
    resolver: zodResolver(changeInitialPasswordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    const fields: PasswordField[] = ['currentPassword', 'newPassword', 'confirmPassword'];
    for (const field of fields) {
      const message = error.fieldErrors[field];
      if (message) {
        setError(field, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const onSubmit = async (values: ChangeInitialPasswordFormValues) => {
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
    } catch {
      // The mapped error is shown above the form.
    }
  };

  return (
    <div>
      <div className="mb-6 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">First sign-in</p>
        <h1 className="text-2xl font-semibold tracking-tight">Choose your own password</h1>
        <p className="text-sm text-muted-foreground">
          Your account still uses the temporary password from your administrator. Set a new password
          to continue.
        </p>
      </div>

      <Alert className="mb-5">
        <AlertTitle>Password rule</AlertTitle>
        <AlertDescription>{PASSWORD_POLICY_MESSAGE}</AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertTitle>Could not change the password</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <form
        className="space-y-4"
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
        noValidate
      >
        <div className="space-y-2">
          <Label htmlFor="current-password">Current temporary password</Label>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.currentPassword)}
            aria-describedby={errors.currentPassword ? 'current-password-error' : undefined}
            {...register('currentPassword')}
          />
          {errors.currentPassword && (
            <p id="current-password-error" className="text-xs font-medium text-destructive">
              {errors.currentPassword.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.newPassword)}
            aria-describedby={errors.newPassword ? 'new-password-error' : 'new-password-hint'}
            {...register('newPassword')}
          />
          {errors.newPassword ? (
            <p id="new-password-error" className="text-xs font-medium text-destructive">
              {errors.newPassword.message}
            </p>
          ) : (
            <p id="new-password-hint" className="text-xs text-muted-foreground">
              At least 10 characters, with upper case, lower case, and a number.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm new password</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? 'confirm-password-error' : undefined}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p id="confirm-password-error" className="text-xs font-medium text-destructive">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving password…' : 'Save password and continue'}
        </Button>
      </form>
    </div>
  );
}

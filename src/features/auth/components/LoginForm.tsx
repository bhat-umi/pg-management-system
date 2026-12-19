import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { loginSchema, passwordResetRequestSchema, type LoginInput } from '@shared/schemas/auth';
import { ADMIN_LOGIN_PATH, LOGIN_PATH } from '@shared/utils/authRouting';
import { zodFieldErrors } from '@shared/utils/zodErrors';

import { FlaskConical, LogOut } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { DEMO_LOGINS, exitDemoMode, isDemoMode, signInDemo, type DemoRole } from '@/lib/demo/mode';

import { useAuth } from '../hooks/useAuth';
import { useLogin } from '../hooks/useLogin';
import { usePasswordReset } from '../hooks/usePasswordReset';

interface LoginFormProps {
  portal: 'owner' | 'admin';
}

export function LoginForm({ portal }: LoginFormProps) {
  const { initError } = useAuth();
  const { login, isPending, error } = useLogin();
  const { sendReset, isPending: isResetPending, error: resetError } = usePasswordReset();

  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (field === 'email' || field === 'password') {
        setError(field, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const onSubmit = async (values: LoginInput) => {
    setResetSent(false);
    const email = values.email.trim().toLowerCase();
    const demoRole = (Object.keys(DEMO_LOGINS) as DemoRole[]).find((role) => {
      const account = DEMO_LOGINS[role];
      return account.email === email && account.password === values.password;
    });
    if (demoRole) {
      signInDemo(demoRole);
      return;
    }
    try {
      await login(values);
    } catch {
      // The hook exposes the mapped error. The form only needs to stay open.
    }
  };

  const handleForgotPassword = async () => {
    clearErrors('email');
    setResetSent(false);

    const parsed = passwordResetRequestSchema.safeParse({ email: getValues('email') });
    if (!parsed.success) {
      const fieldErrors = zodFieldErrors(parsed.error);
      setError('email', {
        type: 'manual',
        message: fieldErrors.email ?? 'Enter your email address first.',
      });
      return;
    }

    try {
      await sendReset(parsed.data);
      setResetSent(true);
    } catch {
      // The reset error is shown below the form.
    }
  };

  const isAdminPortal = portal === 'admin';
  const heading = isAdminPortal ? 'Super Admin sign in' : 'Owner sign in';
  const description = isAdminPortal
    ? 'Manage PG Owner accounts and see their PGs.'
    : 'Use the account your Super Admin created.';

  return (
    <div>
      <div className="mb-6 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {isAdminPortal ? 'Admin panel' : 'PG Owner'}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {initError && (
        <Alert variant="warning" className="mb-5">
          <AlertTitle>Sign-in setup needs attention</AlertTitle>
          <AlertDescription>{initError.message}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertTitle>Could not sign in</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {resetSent && (
        <Alert variant="success" className="mb-5">
          <AlertTitle>Check your email</AlertTitle>
          <AlertDescription>
            If an account exists for that address, a password reset link is on its way.
          </AlertDescription>
        </Alert>
      )}

      {resetError && (
        <Alert variant="destructive" className="mb-5">
          <AlertTitle>Could not send the reset link</AlertTitle>
          <AlertDescription>{resetError.message}</AlertDescription>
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
          <Label htmlFor="login-email">Email</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name@example.com"
              className="pl-9"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="login-email-error" className="text-xs font-medium text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="login-password">Password</Label>
            <button
              type="button"
              className="text-xs font-medium text-primary underline-offset-4 hover:underline disabled:pointer-events-none disabled:opacity-50"
              onClick={() => {
                void handleForgotPassword();
              }}
              disabled={isResetPending}
            >
              {isResetPending ? 'Sending…' : 'Forgot password?'}
            </button>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="pr-10"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              {...register('password')}
            />
            <button
              type="button"
              className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" className="text-xs font-medium text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="mt-6 rounded-lg border border-dashed border-primary/40 bg-accent/40 p-4">
        <div className="flex items-start gap-2">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Try the demo — no Firebase needed</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Uses sample Indian PG data in this browser. Live Firebase mode stays the default.
            </p>
            <div className="mt-3 space-y-2">
              <div className="rounded-md border bg-background/80 p-2.5 text-xs">
                <p className="font-medium">Demo PG Owner</p>
                <p className="break-all text-muted-foreground">{DEMO_LOGINS.owner.email}</p>
                <p className="break-all text-muted-foreground">
                  Password: {DEMO_LOGINS.owner.password}
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="mt-2 w-full"
                  onClick={() => signInDemo('owner')}
                >
                  One-tap demo owner sign in
                </Button>
              </div>
              <div className="rounded-md border bg-background/80 p-2.5 text-xs">
                <p className="font-medium">Demo Super Admin</p>
                <p className="break-all text-muted-foreground">{DEMO_LOGINS.admin.email}</p>
                <p className="break-all text-muted-foreground">
                  Password: {DEMO_LOGINS.admin.password}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2 w-full"
                  onClick={() => signInDemo('admin')}
                >
                  One-tap demo admin sign in
                </Button>
              </div>
            </div>
            {isDemoMode() && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3 w-full"
                onClick={() => exitDemoMode()}
              >
                <LogOut aria-hidden="true" />
                Exit demo mode and use normal sign in
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 border-t pt-4 text-center text-sm text-muted-foreground">
        {isAdminPortal ? (
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            to={LOGIN_PATH}
          >
            PG Owner sign in
          </Link>
        ) : (
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            to={ADMIN_LOGIN_PATH}
          >
            Super Admin sign in
          </Link>
        )}
      </div>
    </div>
  );
}

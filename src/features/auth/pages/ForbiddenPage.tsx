import { LogOut, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

import { LOGIN_PATH, resolveHomePath } from '@shared/utils/authRouting';

import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Button } from '@/components/ui/button';

import { useAuth } from '../hooks/useAuth';
import { useSignOut } from '../hooks/useSignOut';

export function ForbiddenPage() {
  const { profile } = useAuth();
  const { signOut, isPending } = useSignOut(LOGIN_PATH);
  const homePath = profile ? resolveHomePath(profile.role, profile.mustChangePassword) : LOGIN_PATH;

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-accent/40 px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <section className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">You cannot open this page</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This area is for a different account role. Go back to your own area, or sign out and use
          the correct sign-in page.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link to={homePath}>Go to my area</Link>
          </Button>
          <Button type="button" variant="outline" onClick={() => signOut()} disabled={isPending}>
            <LogOut aria-hidden="true" />
            {isPending ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </section>
    </main>
  );
}

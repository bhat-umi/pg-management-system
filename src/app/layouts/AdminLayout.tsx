import { LogOut } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';

import { ADMIN_LOGIN_PATH } from '@shared/utils/authRouting';

import { Brand } from '@/components/common/Brand';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';

const navItems = [
  { to: '/admin/owners', label: 'Owners' },
  { to: '/admin/pgs', label: 'PGs' },
];

export function AdminLayout() {
  const { profile } = useAuth();
  const { signOut, isPending } = useSignOut(ADMIN_LOGIN_PATH);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="container flex min-h-16 flex-wrap items-center gap-x-5 gap-y-2 py-3">
          <Link to="/admin/owners" aria-label="PG Manager admin home" className="rounded-md">
            <Brand compact />
          </Link>

          <nav className="flex items-center gap-1" aria-label="Admin">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <span className="mr-1 hidden max-w-[12rem] truncate text-sm text-muted-foreground md:inline">
              {profile?.displayName}
            </span>
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => signOut()}
              disabled={isPending}
              aria-label="Sign out"
            >
              <LogOut aria-hidden="true" />
              <span className="hidden sm:inline">{isPending ? 'Signing out…' : 'Sign out'}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container py-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}

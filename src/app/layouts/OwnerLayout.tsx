import {
  AlertTriangle,
  BarChart3,
  BedDouble,
  Bell,
  ChevronDown,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PlusCircle,
  Receipt,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';

import { LOGIN_PATH } from '@shared/utils/authRouting';

import { Brand } from '@/components/common/Brand';
import { InstallPrompt } from '@/components/common/InstallPrompt';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { usePg } from '@/features/pg/hooks/usePg';
import { isDemoMode } from '@/lib/demo/mode';

import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/tenants', label: 'Tenants', icon: Users },
  { to: '/app/bills', label: 'Bills', icon: FileText },
  { to: '/app/payments', label: 'Payments', icon: Wallet },
  { to: '/app/expenses', label: 'Expenses', icon: Receipt },
  { to: '/app/complaints', label: 'Complaints', icon: AlertTriangle },
  { to: '/app/notices', label: 'Notices', icon: Megaphone },
  { to: '/app/reminders', label: 'Reminders', icon: Bell },
  { to: '/app/reports', label: 'Reports', icon: BarChart3 },
  { to: '/app/rooms', label: 'Rooms & beds', icon: BedDouble },
  { to: '/app/settings', label: 'Settings', icon: Settings },
  { to: '/app/pg/new', label: 'New PG', icon: PlusCircle },
] as const;

export function OwnerLayout() {
  const { profile } = useAuth();
  const { activePgs, selectedPgId, selectPg } = usePg();
  const { signOut, isPending } = useSignOut(LOGIN_PATH);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="container flex min-h-16 flex-wrap items-center gap-x-4 gap-y-3 py-3">
          <Link to="/app" aria-label="PG Manager owner home" className="rounded-md">
            <Brand compact />
          </Link>

          <div className="min-w-0">
            {activePgs.length > 0 ? (
              <>
                <label htmlFor="pg-switcher" className="sr-only">
                  Selected PG
                </label>
                <div className="relative">
                  <select
                    id="pg-switcher"
                    value={selectedPgId ?? ''}
                    onChange={(event) => selectPg(event.target.value)}
                    className="h-9 w-full min-w-0 max-w-[13rem] appearance-none truncate rounded-md border border-input bg-background py-1.5 pl-3 pr-9 text-sm font-medium shadow-sm sm:max-w-xs"
                  >
                    {activePgs.map((pg) => (
                      <option key={pg.id} value={pg.id}>
                        {pg.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </>
            ) : (
              <Badge variant="outline">No PG yet</Badge>
            )}
          </div>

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

        <nav aria-label="Owner navigation" className="border-t">
          <div className="container flex gap-1 overflow-x-auto py-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </NavLink>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="container py-6 sm:py-8">
        <Outlet />
      </main>
      {!isDemoMode() && <InstallPrompt />}
    </div>
  );
}

import { Outlet } from 'react-router-dom';

import { Brand } from '@/components/common/Brand';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Card, CardContent } from '@/components/ui/card';

export function AuthLayout() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-br from-background via-background to-accent/50">
      <header className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Brand />
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-2 sm:items-center sm:pb-16 sm:pt-0">
        <div className="w-full max-w-md">
          <Card className="shadow-lg shadow-primary/5">
            <CardContent className="p-6 sm:p-8">
              <Outlet />
            </CardContent>
          </Card>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Secure access for PG Owners and administrators.
          </p>
        </div>
      </main>
    </div>
  );
}

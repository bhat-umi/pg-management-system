import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Toaster as SonnerToaster } from 'sonner';

import { DemoBanner } from '@/components/common/DemoBanner';
import { ThemeProvider } from '@/contexts/ThemeProvider';
import { useTheme } from '@/hooks/useTheme';
import { queryClient } from '@/lib/query/queryClient';

import { AuthProvider } from '@/features/auth/context/AuthProvider';

function AppToaster() {
  const { resolvedTheme } = useTheme();
  return <SonnerToaster theme={resolvedTheme} position="top-center" richColors closeButton />;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <DemoBanner />
          {children}
          <AppToaster />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

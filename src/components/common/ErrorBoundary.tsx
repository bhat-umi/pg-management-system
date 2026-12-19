import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The boundary shows a safe screen. The console keeps details for local debugging.
    console.error('Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <section className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">PG Manager</p>
          <h1 className="mt-2 text-2xl font-semibold">This screen ran into a problem</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Reload the page to try again. If the problem continues, sign out and sign in again.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button type="button" onClick={() => window.location.reload()}>
              Reload page
            </Button>
            <Button type="button" variant="outline" asChild>
              <a href="/">Go to start</a>
            </Button>
          </div>
        </section>
      </main>
    );
  }
}

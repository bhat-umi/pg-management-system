import { FlaskConical, RotateCcw, X } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { exitDemoMode, isDemoMode, resetDemoData } from '@/lib/demo/mode';

export function DemoBanner() {
  if (!isDemoMode()) {
    return null;
  }

  return (
    <div
      role="status"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
    >
      <div className="container flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-sm">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Demo mode is on.</strong> All data here is sample data stored in this browser.
            It is not live Firebase data.
          </span>
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => resetDemoData()}>
            <RotateCcw aria-hidden="true" />
            Reset sample data
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => exitDemoMode()}>
            <X aria-hidden="true" />
            Exit demo mode
          </Button>
        </div>
      </div>
    </div>
  );
}

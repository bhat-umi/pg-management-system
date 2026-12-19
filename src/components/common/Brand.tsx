import { Building2 } from 'lucide-react';

import { cn } from '@/lib/utils';

interface BrandProps {
  compact?: boolean;
  className?: string;
}

export function Brand({ compact = false, className }: BrandProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm"
        aria-hidden="true"
      >
        <Building2 className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-base font-semibold leading-tight tracking-tight">
          PG Manager
        </span>
        {!compact && (
          <span className="block text-xs font-medium text-muted-foreground">
            Paying Guest operations
          </span>
        )}
      </span>
    </div>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { COMPLAINT_CATEGORIES, COMPLAINT_PRIORITIES } from '@shared/types/complaints';
import { complaintFormSchema, type ComplaintFormInput } from '@shared/schemas/complaints';
import type { TenantDetails } from '@shared/types/billing';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface ComplaintFormProps {
  tenants?: TenantDetails[];
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: ComplaintFormInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = ['tenantId', 'category', 'title', 'description', 'priority'] as const;
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

const CATEGORY_LABELS: Record<(typeof COMPLAINT_CATEGORIES)[number], string> = {
  plumbing: 'Plumbing',
  electrical: 'Electrical',
  wifi: 'Wi-Fi',
  housekeeping: 'Housekeeping',
  furniture: 'Furniture',
  other: 'Other',
};

const PRIORITY_LABELS: Record<(typeof COMPLAINT_PRIORITIES)[number], string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export function ComplaintForm({
  tenants = [],
  isPending,
  error,
  onSubmit,
  onCancel,
}: ComplaintFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ComplaintFormInput>({
    resolver: zodResolver(complaintFormSchema),
    defaultValues: {
      tenantId: '',
      category: 'other',
      title: '',
      description: '',
      priority: 'medium',
    },
  });

  useEffect(() => {
    if (!error?.fieldErrors) return;
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<ComplaintFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: ComplaintFormInput) => {
    try {
      await onSubmit(values);
    } catch {
      // Parent shows mapped error.
    }
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(submit)(event);
      }}
      noValidate
    >
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Could not save the complaint</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="complaint-tenant">Tenant (optional)</Label>
          <select
            id="complaint-tenant"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.tenantId)}
            {...register('tenantId')}
          >
            <option value="">Common area / not tenant-specific</option>
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.fullName} · Room {tenant.currentAssignment?.roomNumber ?? '—'}
              </option>
            ))}
          </select>
          {errors.tenantId && (
            <p className="text-xs font-medium text-destructive">{errors.tenantId.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="complaint-category">Category</Label>
          <select
            id="complaint-category"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.category)}
            {...register('category')}
          >
            {COMPLAINT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
          {errors.category && (
            <p className="text-xs font-medium text-destructive">{errors.category.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="complaint-priority">Priority</Label>
          <select
            id="complaint-priority"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.priority)}
            {...register('priority')}
          >
            {COMPLAINT_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
          {errors.priority && (
            <p className="text-xs font-medium text-destructive">{errors.priority.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="complaint-title">Title</Label>
          <Input
            id="complaint-title"
            autoComplete="off"
            aria-invalid={Boolean(errors.title)}
            {...register('title')}
          />
          {errors.title && (
            <p className="text-xs font-medium text-destructive">{errors.title.message}</p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="complaint-description">Description</Label>
        <Input
          id="complaint-description"
          autoComplete="off"
          aria-invalid={Boolean(errors.description)}
          {...register('description')}
        />
        {errors.description && (
          <p className="text-xs font-medium text-destructive">{errors.description.message}</p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Save complaint'}
        </Button>
      </div>
    </form>
  );
}

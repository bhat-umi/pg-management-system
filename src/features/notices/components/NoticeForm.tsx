import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';

import { NOTICE_STATUSES } from '@shared/types/notices';
import { noticeFormSchema, type NoticeFormInput } from '@shared/schemas/notices';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { AppError } from '@/lib/errors/app-error';

interface NoticeFormProps {
  initialValues?: Partial<NoticeFormInput>;
  isPending: boolean;
  error: AppError | null;
  onSubmit: (values: NoticeFormInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = ['title', 'body', 'pinned', 'status'] as const;
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

const STATUS_LABELS: Record<(typeof NOTICE_STATUSES)[number], string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
};

export function NoticeForm({
  initialValues,
  isPending,
  error,
  onSubmit,
  onCancel,
}: NoticeFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<NoticeFormInput>({
    resolver: zodResolver(noticeFormSchema),
    defaultValues: {
      title: '',
      body: '',
      pinned: false,
      status: 'published',
      ...initialValues,
    },
  });

  useEffect(() => {
    if (!error?.fieldErrors) return;
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if ((FIELDS as readonly string[]).includes(field)) {
        setError(field as FieldPath<NoticeFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  const submit = async (values: NoticeFormInput) => {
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
          <AlertTitle>Could not save the notice</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="notice-title">Title</Label>
          <Input
            id="notice-title"
            autoComplete="off"
            aria-invalid={Boolean(errors.title)}
            {...register('title')}
          />
          {errors.title && (
            <p className="text-xs font-medium text-destructive">{errors.title.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="notice-status">Status</Label>
          <select
            id="notice-status"
            className={SELECT_CLASS}
            aria-invalid={Boolean(errors.status)}
            {...register('status')}
          >
            {NOTICE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          {errors.status && (
            <p className="text-xs font-medium text-destructive">{errors.status.message}</p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notice-body">Body</Label>
        <Input
          id="notice-body"
          autoComplete="off"
          aria-invalid={Boolean(errors.body)}
          {...register('body')}
        />
        {errors.body && (
          <p className="text-xs font-medium text-destructive">{errors.body.message}</p>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...register('pinned')} />
        Pin this notice
      </label>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Save notice'}
        </Button>
      </div>
    </form>
  );
}

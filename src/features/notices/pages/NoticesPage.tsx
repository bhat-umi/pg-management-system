import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import type { NoticeDetails } from '@shared/types/notices';
import { formatDateOnly } from '@shared/utils/date';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';

import { NoticeForm } from '../components/NoticeForm';
import { useCreateNotice, useNotices, useUpdateNotice } from '../hooks/useNotices';

export function NoticesPage() {
  const { selectedPgId, selectedPg } = usePg();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<NoticeDetails | null>(null);

  const noticesQuery = useNotices(selectedPgId);
  const createNotice = useCreateNotice(selectedPgId ?? '');
  const updateNotice = useUpdateNotice(selectedPgId ?? '');

  const notices = noticesQuery.data ?? [];
  const loadError = noticesQuery.error ? normalizeError(noticesQuery.error) : null;

  const refresh = () => void noticesQuery.refetch();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Notices</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Notice board for {selectedPg?.name ?? 'the selected PG'}.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh notices"
            onClick={refresh}
            disabled={noticesQuery.isFetching}
          >
            <RefreshCw
              className={noticesQuery.isFetching ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            onClick={() => {
              createNotice.reset();
              updateNotice.reset();
              setEditing(null);
              setShowForm((value) => !value);
            }}
          >
            <Plus aria-hidden="true" />
            Add notice
          </Button>
        </div>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>{editing ? 'Edit notice' : 'Create notice'}</CardTitle>
            <CardDescription>Publish an announcement for the PG.</CardDescription>
          </CardHeader>
          <CardContent>
            <NoticeForm
              initialValues={
                editing
                  ? {
                      title: editing.title,
                      body: editing.body,
                      pinned: editing.pinned,
                      status: editing.status,
                    }
                  : undefined
              }
              isPending={createNotice.isPending || updateNotice.isPending}
              error={
                editing
                  ? updateNotice.error
                    ? normalizeError(updateNotice.error)
                    : null
                  : createNotice.error
                    ? normalizeError(createNotice.error)
                    : null
              }
              onSubmit={async (values) => {
                if (editing) {
                  await updateNotice.mutateAsync({ noticeId: editing.id, input: values });
                  setEditing(null);
                  setShowForm(false);
                  toast.success('Notice updated.');
                } else {
                  await createNotice.mutateAsync(values);
                  setShowForm(false);
                  toast.success('Notice published.');
                }
              }}
              onCancel={() => {
                setShowForm(false);
                setEditing(null);
                createNotice.reset();
                updateNotice.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      {noticesQuery.isLoading ? (
        <div className="space-y-3" aria-label="Loading notices">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load notices</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : notices.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <h2 className="text-lg font-semibold">No notices yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Create a notice to share updates with tenants.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Notices">
          {notices.map((notice) => (
            <li key={notice.id}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold tracking-tight">{notice.title}</h2>
                        {notice.pinned && <Badge variant="secondary">Pinned</Badge>}
                        <Badge variant={notice.status === 'published' ? 'success' : 'outline'}>
                          {notice.status}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm">{notice.body}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {notice.publishedAt
                          ? `Published ${formatDateOnly(notice.publishedAt.slice(0, 10))}`
                          : 'Not published'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        updateNotice.reset();
                        createNotice.reset();
                        setEditing(notice);
                        setShowForm(true);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

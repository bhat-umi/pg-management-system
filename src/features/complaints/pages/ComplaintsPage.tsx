import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import type { ComplaintDetails } from '@shared/types/complaints';
import { COMPLAINT_STATUSES } from '@shared/types/complaints';
import { formatDateOnly } from '@shared/utils/date';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

import { getErrorMessage, normalizeError } from '@/lib/errors';

import { usePg } from '@/features/pg/hooks/usePg';
import { useTenants } from '@/features/tenants/hooks/useTenants';

import { ComplaintForm } from '../components/ComplaintForm';
import {
  useComplaints,
  useCreateComplaint,
  useUpdateComplaintStatus,
} from '../hooks/useComplaints';

const STATUS_LABELS: Record<(typeof COMPLAINT_STATUSES)[number], string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export function ComplaintsPage() {
  const { selectedPgId, selectedPg } = usePg();
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState('open');
  const [resolutionNote, setResolutionNote] = useState('');

  const complaintsQuery = useComplaints(selectedPgId, statusFilter);
  const tenantsQuery = useTenants(selectedPgId, '');
  const createComplaint = useCreateComplaint(selectedPgId ?? '');
  const updateStatus = useUpdateComplaintStatus(selectedPgId ?? '');

  const complaints = complaintsQuery.data ?? [];
  const tenants = tenantsQuery.data ?? [];
  const loadError = complaintsQuery.error ? normalizeError(complaintsQuery.error) : null;

  const refresh = () => {
    void complaintsQuery.refetch();
    void tenantsQuery.refetch();
  };

  const handleResolve = async (complaint: ComplaintDetails, nextStatus: string) => {
    try {
      await updateStatus.mutateAsync({
        complaintId: complaint.id,
        status: nextStatus,
        resolutionNote,
      });
      setResolvingId(null);
      setResolutionNote('');
      toast.success('Complaint updated.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Complaints</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Maintenance and complaint log for {selectedPg?.name ?? 'the selected PG'}.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh complaints"
            onClick={refresh}
            disabled={complaintsQuery.isFetching}
          >
            <RefreshCw
              className={complaintsQuery.isFetching ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            onClick={() => {
              createComplaint.reset();
              setShowForm((value) => !value);
            }}
          >
            <Plus aria-hidden="true" />
            Add complaint
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={statusFilter === 'all' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setStatusFilter('all')}
        >
          All
        </Button>
        {COMPLAINT_STATUSES.map((status) => (
          <Button
            key={status}
            type="button"
            variant={statusFilter === status ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter(status)}
          >
            {STATUS_LABELS[status]}
          </Button>
        ))}
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Add complaint</CardTitle>
            <CardDescription>Log a tenant or common-area issue.</CardDescription>
          </CardHeader>
          <CardContent>
            <ComplaintForm
              tenants={tenants}
              isPending={createComplaint.isPending}
              error={createComplaint.error ? normalizeError(createComplaint.error) : null}
              onSubmit={async (values) => {
                await createComplaint.mutateAsync(values);
                setShowForm(false);
                toast.success('Complaint logged.');
              }}
              onCancel={() => {
                setShowForm(false);
                createComplaint.reset();
              }}
            />
          </CardContent>
        </Card>
      )}

      {complaintsQuery.isLoading ? (
        <div className="space-y-3" aria-label="Loading complaints">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load complaints</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : complaints.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <h2 className="text-lg font-semibold">No complaints in this filter</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Log a maintenance issue to track it to resolution.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Complaints">
          {complaints.map((complaint) => (
            <li key={complaint.id}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold tracking-tight">
                          {complaint.title}
                        </h2>
                        <Badge
                          variant={
                            complaint.status === 'open'
                              ? 'destructive'
                              : complaint.status === 'in_progress'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {STATUS_LABELS[complaint.status]}
                        </Badge>
                        <Badge variant="outline">{complaint.priority}</Badge>
                      </div>
                      <p className="mt-1 text-sm">{complaint.description}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {complaint.tenantName ?? 'Common area'}
                        {complaint.roomNumber ? ` · Room ${complaint.roomNumber}` : ''}
                        {complaint.createdAt
                          ? ` · ${formatDateOnly(complaint.createdAt.slice(0, 10))}`
                          : ''}
                      </p>
                      {complaint.resolutionNote && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Resolution: {complaint.resolutionNote}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col gap-2 sm:w-56">
                      <select
                        className={SELECT_CLASS}
                        value={resolvingId === complaint.id ? selectedStatus : complaint.status}
                        onChange={(event) => {
                          setSelectedStatus(event.target.value);
                          setResolvingId(complaint.id);
                          setResolutionNote(complaint.resolutionNote ?? '');
                        }}
                        aria-label={`Status for ${complaint.title}`}
                      >
                        {COMPLAINT_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABELS[status]}
                          </option>
                        ))}
                      </select>
                      {resolvingId === complaint.id && (
                        <>
                          <Input
                            placeholder="Closing note (optional)"
                            value={resolutionNote}
                            onChange={(event) => setResolutionNote(event.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => void handleResolve(complaint, selectedStatus)}
                              disabled={updateStatus.isPending}
                            >
                              Save
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setResolvingId(null);
                                setResolutionNote('');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </>
                      )}
                      {resolvingId !== complaint.id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setResolvingId(complaint.id);
                            setSelectedStatus(complaint.status);
                            setResolutionNote(complaint.resolutionNote ?? '');
                          }}
                        >
                          Update status
                        </Button>
                      )}
                    </div>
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

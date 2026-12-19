import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ComplaintFormInput } from '@shared/schemas/complaints';

import { complaintService } from '../services/complaintService.instance';

export function useComplaints(pgId: string | null, status = 'all') {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'complaints', status],
    queryFn: () => complaintService.listComplaints(pgId ?? '', status),
    enabled: Boolean(pgId),
  });
}

export function useComplaintsForTenant(pgId: string | null, tenantId: string | null) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'complaints', 'tenant', tenantId ?? 'none'],
    queryFn: () => complaintService.listComplaintsForTenant(pgId ?? '', tenantId ?? ''),
    enabled: Boolean(pgId && tenantId),
  });
}

function useInvalidatePg(pgId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId] });
  };
}

export function useCreateComplaint(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: (input: ComplaintFormInput) => complaintService.createComplaint(pgId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateComplaintStatus(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({
      complaintId,
      status,
      resolutionNote,
    }: {
      complaintId: string;
      status: string;
      resolutionNote: string;
    }) => complaintService.updateStatus(pgId, complaintId, status, resolutionNote),
    onSuccess: invalidate,
  });
}

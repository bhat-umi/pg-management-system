import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { NoticeFormInput } from '@shared/schemas/notices';

import { noticeService } from '../services/noticeService.instance';

export function useNotices(pgId: string | null) {
  return useQuery({
    queryKey: ['pg', pgId ?? 'none', 'notices'],
    queryFn: () => noticeService.listNotices(pgId ?? ''),
    enabled: Boolean(pgId),
  });
}

function useInvalidatePg(pgId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['pg', pgId] });
  };
}

export function useCreateNotice(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: (input: NoticeFormInput) => noticeService.createNotice(pgId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateNotice(pgId: string) {
  const invalidate = useInvalidatePg(pgId);
  return useMutation({
    mutationFn: ({ noticeId, input }: { noticeId: string; input: NoticeFormInput }) =>
      noticeService.updateNotice(pgId, noticeId, input),
    onSuccess: invalidate,
  });
}

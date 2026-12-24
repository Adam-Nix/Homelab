import { useMutation } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { ReportInput } from '~/api/contract/account';
import { ApiError } from '~/api/errors';

export function useReport(onSent: () => void) {
  return useMutation({
    mutationFn: async (report: ReportInput) => (await browserApi()).createReport({ body: report }),
    onSuccess: onSent,
  });
}

export const isTooMany = (error: unknown) => error instanceof ApiError && error.status === 429;

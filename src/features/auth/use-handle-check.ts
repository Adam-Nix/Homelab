import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { isHandle } from './handle';

/** Long enough to let someone finish typing. */
const pause = 400;

export type HandleState = 'unknown' | 'checking' | 'free' | 'taken' | 'failed';

export function useHandleCheck(handle: string): HandleState {
  const [settled, setSettled] = useState(handle);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(handle), pause);
    return () => clearTimeout(timer);
  }, [handle]);

  const check = useQuery({
    queryKey: ['handle', settled],
    queryFn: async ({ signal }) =>
      (await browserApi()).checkHandle({ params: { handle: settled } }, { signal }),
    enabled: isHandle(settled),
    retry: false,
    staleTime: 0,
  });

  if (!isHandle(handle)) return 'unknown';
  if (settled !== handle || check.isFetching) return 'checking';
  if (check.isError) return 'failed';
  if (!check.data) return 'unknown';
  return check.data.data.available ? 'free' : 'taken';
}

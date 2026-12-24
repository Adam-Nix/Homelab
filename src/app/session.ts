import { useQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { Session } from '~/api/contract/account';
import { queries } from '~/api/queries';

const visitor: Session = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };

/** Who is signed in. A visitor until the service says otherwise. */
export function useSession(): Session {
  return useQuery(queries.session(browserApi)).data?.data ?? visitor;
}

export const signInPath = (next: string) => `/sign-in?next=${encodeURIComponent(next)}`;

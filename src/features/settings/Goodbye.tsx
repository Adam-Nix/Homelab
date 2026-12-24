import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { messages as appMessages } from '~/app/messages';
import { ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { clearPrivateData } from '~/offline/private-data';
import { enterSession } from '../auth/session-change';
import { clearDraft } from '../draft/draft-rack';
import { messages } from './messages';

const visitor = { person: null, role: 'visitor' as const, csrfToken: '', unreadNotifications: 0 };

/** The last page. The account has gone, so this device is emptied of it too. */
export function Goodbye() {
  const client = useQueryClient();
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    page.current?.querySelector('h1')?.focus();
    clearDraft();
    void clearPrivateData().then(() => enterSession(client, visitor));
  }, [client]);

  return (
    <div ref={page}>
      <State
        icon="check"
        level={1}
        title={messages.gone.title}
        actions={<ButtonLink to="/">{appMessages.goHome}</ButtonLink>}
      >
        <p>{messages.gone.text}</p>
      </State>
    </div>
  );
}

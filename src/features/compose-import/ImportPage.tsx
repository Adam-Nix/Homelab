import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { AppRef } from '~/api/contract/catalogue';
import { ButtonLink } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import { addInputFor } from '~/features/add-app/custom-app';
import { MachineField } from '~/features/my-rack/MachineField';
import { SyncStatus } from '~/features/my-rack/SyncStatus';
import { useEdit } from '~/features/my-rack/use-edit';
import type { MyRackState } from '~/offline/rack-edit';
import { machineOf } from '~/rules/machines';
// Not `lazy()`: this is the route's own file, and the box must be the same one from the first paint.
import ComposeImport from './ComposeImport';
import styles from './ImportPage.module.css';
import { messages } from './messages';

interface ImportPageProps {
  state: MyRackState;
  /** `null` means the page was opened to receive shared text, and none came. */
  sharedText?: string | null;
  onSharedTextTaken?: () => void;
}

export function ImportPage({ state, sharedText, onSharedTextTaken }: ImportPageProps) {
  const { run, busy } = useEdit(state);
  const { say } = useToasts();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);

  const { hardware } = state.rack;
  const [chosen, setHostId] = useState<string | null>(null);
  const hostId = machineOf(hardware, { hostId: chosen });

  const add = async (apps: AppRef[]) => {
    if (sending) return;
    setSending(true);
    // Typed-in apps were checked, and any warning accepted, when they were typed.
    const items = apps.map((app) => ({
      app,
      input: { ...addInputFor(app, app.slug === null), ...(hostId !== null && { hostId }) },
    }));
    const outcome = await run({ kind: 'import', items }, messages.failed);
    // Still sending, as far as the list is concerned, until the page has been left.
    if (!outcome) {
      setSending(false);
      return;
    }
    say(outcome.status === 'waiting' ? messages.doneWaiting(apps.length) : messages.done(apps.length));
    await navigate('/my-homelab');
  };

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title}</h1>
        <p>{messages.intro}</p>
        <div>
          <ButtonLink to="/my-homelab" icon="back">
            {messages.back}
          </ButtonLink>
        </div>
      </header>
      <SyncStatus state={state} />
      <div className={styles.panel}>
        {sharedText === null && <p>{messages.nothingShared}</p>}
        <MachineField hardware={hardware} value={hostId} onChange={setHostId} disabled={busy || sending} />
        <ComposeImport
          ownAppIds={state.rack.items.map((item) => item.app.id)}
          busy={busy || sending}
          initialText={sharedText ?? undefined}
          onFilled={onSharedTextTaken}
          visibility={state.rack.visibility}
          onLinkOnly={() => void run({ kind: 'rack', input: { visibility: 'link' } }, messages.linkFailed)}
          onConfirm={(apps) => void add(apps)}
        />
      </div>
    </div>
  );
}

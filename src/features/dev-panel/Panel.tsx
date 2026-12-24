import { useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { endpoints } from '~/api/contract/endpoints';
import { readMockOutbox } from '~/api/mock-outbox';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { SelectField } from '~/components/Field';
import { Hint } from '~/components/Notice';
import styles from './Panel.module.css';
import { messages } from './messages';
import { type Forced, failures, forceCookie, readForced } from './mock-force';

const everyone = [
  { handle: 'ada', name: 'Ada' },
  { handle: 'mara', name: 'Mara' },
  { handle: 'tomek', name: 'Tomek' },
  { handle: 'rowan', name: 'Rowan (moderator)' },
];

export function Panel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={styles.corner} data-print="hide">
        <Button icon="settings" iconOnly onClick={() => setOpen(true)}>
          {messages.open}
        </Button>
      </div>
      {open && (
        <Dialog title={messages.title} onClose={() => setOpen(false)}>
          <Failures />
          <People />
        </Dialog>
      )}
    </>
  );
}

function force(forced: Forced | null) {
  document.cookie = forceCookie(forced);
  location.reload();
}

function Failures() {
  const current = readForced(document.cookie);
  const [operation, setOperation] = useState(current?.operation ?? '*');
  const [status, setStatus] = useState(String(current?.status ?? 500));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const chosen = failures.find((one) => String(one) === status);
        if (chosen !== undefined) force({ operation, status: chosen });
      }}
    >
      <h3>{messages.failures}</h3>
      <p>{current ? messages.now(current.operation, String(current.status)) : messages.off}</p>
      <SelectField
        label={messages.operation}
        value={operation}
        onChange={(event) => setOperation(event.target.value)}
      >
        <option value="*">{messages.every}</option>
        {Object.keys(endpoints).map((id) => (
          <option key={id}>{id}</option>
        ))}
      </SelectField>
      <SelectField
        label={messages.failure}
        value={status}
        onChange={(event) => setStatus(event.target.value)}
      >
        {failures.map((one) => (
          <option key={one}>{one}</option>
        ))}
      </SelectField>
      <Button type="submit" look="main">
        {messages.apply}
      </Button>
      {current && <Button onClick={() => force(null)}>{messages.clear}</Button>}
    </form>
  );
}

async function signInAs(handle: string) {
  const email = `${handle}@example.test`;
  const api = await browserApi();
  await api.sendEmailLink({ body: { email } });
  const link = await readMockOutbox(email);
  const token = link && new URL(link, location.origin).searchParams.get('token');
  if (!token) throw new Error('No link was sent.');
  await api.openEmailLink({ body: { token } });
  location.reload();
}

function People() {
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  return (
    <section>
      <h3>{messages.people}</h3>
      <div className={styles.people}>
        {everyone.map(({ handle, name }) => (
          <Button
            key={handle}
            busy={busy === handle}
            onClick={() => {
              setBusy(handle);
              setFailed(false);
              signInAs(handle).catch(() => {
                setBusy(null);
                setFailed(true);
              });
            }}
          >
            {messages.signIn(name)}
          </Button>
        ))}
      </div>
      {failed && <Hint tone="error">{messages.signInFailed}</Hint>}
    </section>
  );
}

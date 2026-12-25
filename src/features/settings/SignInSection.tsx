import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import type { Settings } from '~/api/contract/account';
import { keys } from '~/api/queries';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { registerPasskey } from '../auth/ceremonies';
import { ProblemHint } from '../auth/ProblemHint';
import { alreadyRegistered, passkeysSupported, wasCancelled } from '../auth/passkey-support';
import { keepSession } from '../auth/session-change';
import { messages } from './messages';
import { Section, Status } from './Section';
import { SignOutElsewhere } from './SignOutElsewhere';

const text = messages.signIn;

/**
 * With the session gone the handle looks taken by someone else (409), so the
 * service is asked who is here before anything is said.
 */
async function endedSession(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  try {
    const { data } = await (await browserApi()).getSession();
    if (data.person) return null;
  } catch {
    return null;
  }
  return new ApiError({ type: 'about:blank', title: 'Signed out', status: 401 });
}

export function SignInSection({ settings }: { settings: Settings }) {
  const client = useQueryClient();
  const hydrated = useHydrated();
  const supported = hydrated && passkeysSupported();
  const [state, setState] = useState<{ busy?: true; said?: string; error?: unknown }>({});

  async function add() {
    setState({ busy: true });
    try {
      const { handle, displayName } = settings;
      const signed = await registerPasskey({ handle, displayName });
      // The service starts a fresh session, with a new token for changes.
      await keepSession(client, signed.session);
      await client.invalidateQueries({ queryKey: keys.settings });
      setState({ said: text.added });
    } catch (error) {
      if (wasCancelled(error)) setState({ said: text.cancelled });
      else if (alreadyRegistered(error)) setState({ said: text.already });
      else setState({ error: (await endedSession(error)) ?? error });
    }
  }

  return (
    <Section id="sign-in" title={text.title}>
      <p>{text.passkeys(settings.passkeys)}</p>
      <p>{settings.email ? text.email(settings.email) : text.noEmail}</p>
      {supported && (
        <Button icon="key" busy={state.busy} onClick={() => void add()}>
          {text.add}
        </Button>
      )}
      {hydrated && !supported && <p>{text.unsupported}</p>}
      {state.error !== undefined && <ProblemHint error={state.error} />}
      <Status>{state.said}</Status>
      <SignOutElsewhere hasEmail={settings.email !== null} />
    </Section>
  );
}

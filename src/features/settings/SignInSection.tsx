import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { Settings } from '~/api/contract/account';
import { keys } from '~/api/queries';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { registerPasskey } from '../auth/ceremonies';
import { describeError } from '../auth/describe-error';
import { alreadyRegistered, passkeysSupported, wasCancelled } from '../auth/passkey';
import { keepSession } from '../auth/session-change';
import { messages } from './messages';
import { Section, Status } from './Section';

const text = messages.signIn;

export function SignInSection({ settings }: { settings: Settings }) {
  const client = useQueryClient();
  const hydrated = useHydrated();
  const supported = hydrated && passkeysSupported();
  const [state, setState] = useState<{ busy?: true; said?: string; error?: string }>({});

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
      else setState({ error: alreadyRegistered(error) ? text.already : describeError(error) });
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
      {state.error && <Hint tone="error">{state.error}</Hint>}
      <Status>{state.said}</Status>
    </Section>
  );
}

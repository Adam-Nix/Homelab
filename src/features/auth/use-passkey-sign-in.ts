import { useEffect, useRef, useState } from 'react';
import { ApiError } from '~/api/errors';
import type { Output } from '~/api/contract/endpoints';
import { signInWithPasskey } from './ceremonies';
import { describeError } from './describe-error';
import { signInMessages } from './sign-in-messages';
import { autofillSupported, wasCancelled } from './passkey-support';

/**
 * Signing in by button, and by picking a passkey from the e-mail field's
 * autofill list. A browser allows one request at a time, so the button ends
 * the waiting autofill request before it starts its own.
 */
export function usePasskeySignIn(
  onSignedIn: (signed: Output<'passkeySignIn'>) => Promise<void>,
  offerAutofill: boolean,
) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);
  const waiting = useRef<AbortController | null>(null);
  const done = useRef(onSignedIn);

  useEffect(() => {
    done.current = onSignedIn;
  }, [onSignedIn]);

  useEffect(() => {
    if (!offerAutofill) return;
    const controller = new AbortController();
    waiting.current = controller;
    void (async () => {
      if (!(await autofillSupported()) || controller.signal.aborted) return;
      try {
        await done.current(await signInWithPasskey({ autofill: true, signal: controller.signal }));
      } catch (error) {
        // Nobody asked for this request. Only the service refusing a passkey they
        // picked is worth words; a browser that cannot wait in the background is not.
        if (error instanceof ApiError) {
          setNote({ text: describeError(error), failed: true });
        }
      }
    })();
    return () => controller.abort();
  }, [offerAutofill]);

  async function start() {
    waiting.current?.abort();
    setBusy(true);
    setNote(null);
    try {
      await done.current(await signInWithPasskey());
    } catch (error) {
      setNote(
        wasCancelled(error)
          ? { text: signInMessages.cancelled, failed: false }
          : { text: describeError(error), failed: true },
      );
      setBusy(false);
    }
  }

  return { busy, note, start };
}

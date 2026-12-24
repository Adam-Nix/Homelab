import { useId, useMemo, useRef, useState } from 'react';
import { ApiError, problemTypes } from '~/api/errors';
import { checkText } from '~/privacy/guard';
import { messages } from './messages';

/** `accept` is what goes in the request's `acceptPrivacyWarning`. */
export type Send = (accept: true | undefined) => unknown;

export interface PrivacyCheck {
  /** A gentle warning to show while someone types. */
  hint: string | null;
  /** Set after a save was held back. Give it to the field as its error. */
  error: string | null;
  /** Show `SaveAnyway` when true. Never true for keys and passwords. */
  canSaveAnyway: boolean;
  /**
   * Sends unless the text should be held. Resolves to false when it was held,
   * here or by the server. Other failures are thrown for the caller to report.
   */
  save: (send: Send) => Promise<boolean>;
  saveAnyway: () => Promise<boolean>;
  id: string;
}

interface Held {
  text: string;
  why: 'warn' | 'block' | 'server';
}

/** The privacy guard for one form. Pass every free-text value the save will send. */
export function usePrivacyCheck(...values: string[]): PrivacyCheck {
  const text = values.join('\n');
  const findings = useMemo(() => checkText(text), [text]);
  const [held, setHeld] = useState<Held | null>(null);
  const last = useRef<Send | null>(null);
  const id = useId();

  const what = messages.what(findings.map((finding) => finding.kind));
  const blocked = findings.some((finding) => finding.severity === 'block');
  // Changing the text puts the question away.
  const current = held?.text === text ? held.why : null;

  const attempt = async (send: Send, accept: true | undefined) => {
    last.current = send;
    if (blocked) {
      setHeld({ text, why: 'block' });
      return false;
    }
    if (findings.length > 0 && !accept) {
      setHeld({ text, why: 'warn' });
      return false;
    }
    try {
      await send(accept);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const { type } = error.problem;
      if (type === problemTypes.looksSecret) setHeld({ text, why: 'block' });
      else if (type === problemTypes.looksPrivate) setHeld({ text, why: 'server' });
      else throw error;
      return false;
    }
    setHeld(null);
    return true;
  };

  const errors = {
    warn: messages.held(what),
    block: messages.blocked,
    server: messages.serverHeld,
  };

  return {
    id,
    hint: current || findings.length === 0 ? null : blocked ? messages.blocked : messages.hint(what),
    error: current ? errors[current] : null,
    canSaveAnyway: current === 'warn' || current === 'server',
    save: (send) => attempt(send, undefined),
    saveAnyway: async () => (last.current ? attempt(last.current, true) : false),
  };
}

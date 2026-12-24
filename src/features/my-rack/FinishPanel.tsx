import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { Finish } from '~/api/contract/racks';
import { ApiError } from '~/api/errors';
import { queries } from '~/api/queries';
import { Hint } from '~/components/Notice';
import { finishNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import styles from './panels.module.css';
import { messages } from './messages';

const text = messages.finish;
const needsInvite = (finish: Finish) => finish === 'blueprint' || finish === 'oxide';

/** Four small racks to pick from. */
export function FinishPanel({ state }: { state: MyRackState }) {
  const current = state.rack.finish;
  const invite = useQuery(queries.invite(browserApi));
  // Until the answer is here nothing is locked; the service has the last word anyway.
  const locked = invite.data?.data.finishesUnlocked === false;
  const [refused, setRefused] = useState(false);
  const [said, setSaid] = useState<'saved' | 'failed' | null>(null);
  const [sending, setSending] = useState(false);
  const waiting = state.queued.some((edit) => edit.kind === 'rack' && edit.input.finish !== undefined);
  const unsent = state.keptAfterReload ? messages.note.waiting : messages.note.unkept;
  const status = waiting
    ? sending
      ? ''
      : unsent
    : said === 'saved'
      ? messages.visibility.saved
      : said === 'failed'
        ? messages.failed.setting
        : '';

  const choose = async (finish: Finish) => {
    setRefused(false);
    setSaid(null);
    setSending(true);
    try {
      const outcome = await state.edit({ kind: 'rack', input: { finish } });
      setSaid(outcome.status === 'saved' ? 'saved' : null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) setRefused(true);
      else setSaid('failed');
    }
    setSending(false);
  };

  return (
    <section className={styles.panel}>
      <h2>{text.title}</h2>
      <fieldset className={styles.form}>
        <legend>{text.title}</legend>
        <div className={styles.swatches}>
          {Finish.options.map((finish) => (
            <label key={finish} className={styles.swatch}>
              <span className={styles.mini} data-finish={finish} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className={styles.pick}>
                <input
                  type="radio"
                  name="finish"
                  value={finish}
                  checked={finish === current}
                  disabled={locked && needsInvite(finish) && finish !== current}
                  onChange={() => void choose(finish)}
                  data-needs-script
                />
                {finishNames[finish]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {refused && <Hint tone="error">{text.refused}</Hint>}
      {locked && (
        <p>
          {text.locked} <Link to="/invite">{text.invite}</Link>
        </p>
      )}
      <p role="status" className={styles.status}>
        {status}
      </p>
    </section>
  );
}

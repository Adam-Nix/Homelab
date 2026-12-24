import { useEffect, useId, useRef, useState } from 'react';
import type { StoppedItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Time } from '~/components/Time';
import { useToasts } from '~/components/Toasts';
import { AppName } from '~/features/rack/RackLists';
import { reasonNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import { ReasonForm } from './ReasonForm';
import styles from './panels.module.css';
import { messages } from './messages';
import { saveWords } from './save-words';
import { useEdit } from './use-edit';

const text = messages.stopped;

/** Everything you gave up on, and why. */
export function StoppedPanel({ state }: { state: MyRackState }) {
  const { stopped } = state.rack;
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <section id="stopped" className={styles.panel}>
      <h2 ref={heading} tabIndex={-1}>
        {text.title}
      </h2>
      {stopped.length === 0 ? (
        <p>{text.none}</p>
      ) : (
        <ul role="list" className={styles.list}>
          {stopped.map((item) => (
            <Entry
              key={item.id}
              item={item}
              state={state}
              // The row is about to go, so focus goes to the list's heading.
              onGone={() => heading.current?.focus()}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Entry({ item, state, onGone }: { item: StoppedItem; state: MyRackState; onGone: () => void }) {
  const [mode, setMode] = useState<'idle' | 'edit' | 'forget'>('idle');
  const { run, busy } = useEdit(state);
  const { say } = useToasts();
  const row = useRef<HTMLLIElement>(null);
  const warning = useId();
  const { name } = item.app;

  const opened = useRef<'edit' | 'forget' | null>(null);

  // The pressed button is replaced, so focus goes to what took its place, and back again.
  useEffect(() => {
    const target =
      mode === 'edit'
        ? 'select'
        : mode === 'forget'
          ? '[data-keep]'
          : opened.current && `[data-opens="${opened.current}"]`;
    if (target) row.current?.querySelector<HTMLElement>(target)?.focus();
    opened.current = mode === 'idle' ? null : mode;
  }, [mode]);

  const close = () => setMode('idle');

  return (
    <li ref={row} className={styles.entry}>
      <p className={styles.between}>
        <strong>
          <AppName app={item.app} />
        </strong>
        <span className={styles.quiet}>
          <Time iso={item.stoppedAt} format="month" />
        </span>
      </p>
      {mode !== 'edit' && (
        <>
          {item.reason && <p>{reasonNames[item.reason]}</p>}
          {item.note && <blockquote>{item.note}</blockquote>}
          {item.movedTo && <p>{text.movedTo(item.movedTo.name)}</p>}
        </>
      )}
      {mode === 'edit' && (
        <ReasonForm
          stopped={item}
          state={state}
          onSaved={(outcome) => {
            say(saveWords(outcome, messages.reason.saved));
            close();
          }}
        >
          <Button onClick={close}>{text.cancel}</Button>
        </ReasonForm>
      )}
      {mode === 'forget' && (
        <>
          <p id={warning}>{text.forgetWarning(name)}</p>
          <div className={styles.actions}>
            <Button
              look="danger"
              busy={busy}
              onClick={() => {
                onGone();
                void run({ kind: 'forget', stoppedId: item.id }, messages.failed.forget(name)).then(
                  (done) => done && say(text.forgotten(name)),
                );
              }}
            >
              {text.forgetConfirm}
            </Button>
            <Button data-keep aria-describedby={warning} onClick={close}>
              {text.keep}
            </Button>
          </div>
        </>
      )}
      {mode === 'idle' && (
        <div className={styles.actions}>
          <Button
            look="plain"
            aria-label={text.edit(name)}
            data-opens="edit"
            onClick={() => setMode('edit')}
            data-needs-script
          >
            {text.editShort}
          </Button>
          <Button
            look="plain"
            aria-label={text.back(name)}
            busy={busy}
            onClick={() => {
              onGone();
              void run({ kind: 'restore', stoppedId: item.id }, messages.failed.undo(name)).then(
                (done) => done && say(text.restored(name)),
              );
            }}
            data-needs-script
          >
            {text.backShort}
          </Button>
          <Button
            look="plain"
            aria-label={text.forget(name)}
            data-opens="forget"
            onClick={() => setMode('forget')}
            data-needs-script
          >
            {text.forgetShort}
          </Button>
        </div>
      )}
    </li>
  );
}

import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { Visibility } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Choice } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { appKey } from '~/offline/identity';
import type { RackEdit } from '~/offline/rack-edit';
import { useMyRack } from '~/offline/use-my-rack';
import { ProblemHint } from '../auth/ProblemHint';
import { ChooseVersion } from '~/features/privacy-check/ChooseVersion';
import { PublicCaution } from '../privacy-check/PublicCaution';
import { AppsStep, type Unsaved } from './AppsStep';
import { DoneStep } from './DoneStep';
import { HardwareStep } from './HardwareStep';
import { messages } from './messages';
import { visibilityOptions } from '~/messages/vocabulary';
import styles from './welcome.module.css';

const last = messages.steps.length;

/** The step lives in the address, so "back" goes back one. */
function useStep() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const asked = Number(search.get('step') ?? 1);
  const step = Number.isInteger(asked) && asked >= 1 && asked <= last ? asked : 1;
  const go = (to: number) => {
    // Whatever else the address carries, such as the way back, goes along.
    const kept = new URLSearchParams(search);
    kept.set('step', String(to));
    void navigate(`?${kept.toString()}`);
  };
  return { step, go };
}

export function WelcomePage() {
  const mine = useMyRack();
  const hydrated = useHydrated();
  // What was in the rack on arriving. Only what is added after that can be taken out here.
  const [before] = useState(() => new Set(mine.rack.items.map((item) => appKey(item.app))));
  const { step, go } = useStep();
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [unsaved, setUnsaved] = useState<Unsaved[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [chosen, setChosen] = useState<Visibility | null>(null);
  const visibility = chosen ?? mine.rack.visibility;

  /** Saved at once, as the button says, without moving on a step. */
  async function linkOnly() {
    setError(null);
    try {
      await mine.edit({ kind: 'rack', input: { visibility: 'link' } });
      setChosen(null);
    } catch (problem) {
      setError(problem);
    }
  }

  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    setError(null);
    heading.current?.focus();
  }, [step]);

  async function save(change: RackEdit) {
    setBusy(true);
    setError(null);
    try {
      const outcome = await mine.edit(change);
      setWaiting(outcome.status === 'waiting');
      go(step + 1);
    } catch (problem) {
      setError(problem);
    }
    setBusy(false);
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title}</h1>
        <p className={styles.progress}>{messages.progress(step, last)}</p>
        <noscript>
          <p>{messages.needsScript}</p>
        </noscript>
      </header>
      <section className={styles.panel} aria-labelledby={`${formId}-step`}>
        <h2 id={`${formId}-step`} ref={heading} tabIndex={-1}>
          {messages.steps[step - 1]}
        </h2>
        {mine.conflict && <ChooseVersion />}
        {waiting && mine.waiting > 0 && !mine.conflict && (
          <Hint>{mine.keptAfterReload ? messages.waiting : messages.unkept}</Hint>
        )}
        {step < 3 && mine.rack.visibility === 'public' && <Hint>{messages.publicForNow}</Hint>}
        {step === 1 && <AppsStep mine={mine} before={before} onUnsaved={setUnsaved} />}
        {step === 2 && (
          <HardwareStep
            rack={mine.rack}
            formId={formId}
            onSave={(hardware) => void save({ kind: 'rack', input: { hardware } })}
          />
        )}
        {step === 3 && (
          <form
            id={formId}
            method="post"
            className={styles.panelFields}
            onSubmit={(event) => {
              event.preventDefault();
              void save({ kind: 'rack', input: { visibility } });
            }}
          >
            <p>{messages.visibility.lead}</p>
            <fieldset className={styles.fields} disabled={!hydrated}>
              <Choice
                legend={messages.visibility.legend}
                name="visibility"
                value={visibility}
                options={visibilityOptions}
                onChange={setChosen}
              />
            </fieldset>
            <PublicCaution
              apps={mine.rack.items.map((item) => item.app)}
              visibility={visibility}
              onLinkOnly={() => void linkOnly()}
            />
          </form>
        )}
        {step === last && <DoneStep rack={mine.rack} />}
        {unsaved.map(({ key, name, error: problem }) => (
          <Fragment key={key}>
            {name !== null && <Hint tone="error">{messages.apps.notSaved(name)}</Hint>}
            <ProblemHint error={problem} />
          </Fragment>
        ))}
        {error !== null && <ProblemHint error={error} />}
      </section>
      <div className={styles.actions}>
        {step === 1 && (
          <Button look="main" disabled={!hydrated} onClick={() => go(2)}>
            {mine.rack.items.length > 0 ? messages.carryOn : messages.skip}
          </Button>
        )}
        {(step === 2 || step === 3) && (
          <>
            <Button look="main" type="submit" form={formId} busy={busy} disabled={!hydrated}>
              {messages.save}
            </Button>
            <Button
              disabled={!hydrated}
              onClick={() => {
                // What was ticked and then skipped was never saved, so coming back must not show it.
                setChosen(null);
                go(step + 1);
              }}
            >
              {messages.skip}
            </Button>
          </>
        )}
        {step > 1 && (
          <Button look="plain" icon="back" disabled={!hydrated} onClick={() => go(step - 1)}>
            {messages.back}
          </Button>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { Visibility } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Checkbox } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { TypeItIn } from '~/features/add-app/TypeItIn';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
import { categoryNames } from '~/messages/vocabulary';
import styles from './ComposeImport.module.css';
import { messages } from './messages';

export interface Found {
  apps: AppRef[];
  /** Image names with no match, kept only while this list is on screen. */
  unmatched: string[];
}

interface ImportReviewProps {
  found: Found;
  ownAppIds: string[];
  busy?: boolean;
  onConfirm: (apps: AppRef[]) => void;
  onAgain: () => void;
  visibility: Visibility;
  onLinkOnly: () => void;
  noted?: boolean;
}

const text = messages.review;

/** What was found, all unticked: nothing goes in without a tick. */
export function ImportReview(props: ImportReviewProps) {
  const { found, ownAppIds, busy, onConfirm, onAgain } = props;
  const [byHand, setByHand] = useState<{ image: string; app: AppRef }[]>([]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [naming, setNaming] = useState<string | null>(null);
  const [none, setNone] = useState(false);
  /** What was in the rack when the button was pressed, so that the list holds still while it is sent. */
  const [before, setBefore] = useState(ownAppIds);
  const inRack = busy ? before : ownAppIds;
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const owned = found.apps.filter((app) => inRack.includes(app.id));
  const offered = [
    ...found.apps.filter((app) => !inRack.includes(app.id)),
    ...byHand.map((entry) => entry.app),
  ];
  const chosen = offered.filter((app) => ticked.has(app.id));
  const unmatched = found.unmatched.filter((image) => !byHand.some((entry) => entry.image === image));
  const all = offered.length > 0 && chosen.length === offered.length;

  const tick = (id: string, on: boolean) => {
    setNone(false);
    setTicked((before) => {
      const next = new Set(before);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <div className={styles.form}>
      <h2 ref={heading} tabIndex={-1}>
        {offered.length === 0 && owned.length > 0 ? text.nothingNew : text.title(found.apps.length)}
      </h2>
      {offered.length > 0 && (
        <>
          <p>{text.nothingYet}</p>
          <ul role="list" className={styles.choices} ref={list}>
            {offered.map((app) => (
              <li key={app.id}>
                <Checkbox
                  label={app.name}
                  hint={categoryNames[app.category]}
                  checked={ticked.has(app.id)}
                  onChange={(event) => tick(app.id, event.target.checked)}
                />
              </li>
            ))}
          </ul>
          {!props.noted && (
            <PublicCaution apps={chosen} visibility={props.visibility} onLinkOnly={props.onLinkOnly} />
          )}
          <div className={styles.actions}>
            <Button
              look="main"
              busy={busy}
              onClick={() => {
                if (chosen.length > 0) {
                  setBefore(ownAppIds);
                  onConfirm(chosen);
                  return;
                }
                setNone(true);
                list.current?.querySelector('input')?.focus();
              }}
            >
              {text.add(chosen.length)}
            </Button>
            <Button onClick={() => setTicked(new Set(all ? [] : offered.map((app) => app.id)))}>
              {all ? text.untickAll : text.tickAll}
            </Button>
          </div>
          <div role="status">{none && <Hint tone="error">{text.none}</Hint>}</div>
        </>
      )}
      {owned.length > 0 && (
        <section className={styles.section}>
          <h3>{text.owned}</h3>
          <p>{text.ownedNote(owned.length)}</p>
          <p className={styles.quiet}>{owned.map((app) => app.name).join(', ')}</p>
        </section>
      )}
      {unmatched.length > 0 && (
        <section className={styles.section}>
          <h3>{text.unmatched}</h3>
          <p>{text.unmatchedNote}</p>
          <ul role="list" className={styles.unmatched} ref={rows}>
            {unmatched.map((image) => (
              <li key={image}>
                <div className={styles.image}>
                  <code>{image}</code>
                  <Button
                    look="plain"
                    data-image={image}
                    aria-label={text.byHandName(image)}
                    onClick={() => setNaming(image)}
                  >
                    {text.byHand}
                  </Button>
                </div>
                {naming === image && (
                  <TypeItIn
                    initialName={image.slice(image.lastIndexOf('/') + 1)}
                    onPick={(_, app) => {
                      setByHand((before) => [...before, { image, app }]);
                      tick(app.id, true);
                      setNaming(null);
                      heading.current?.focus();
                    }}
                    onCancel={() => {
                      setNaming(null);
                      // Back to the button that opened the form.
                      requestAnimationFrame(() =>
                        rows.current?.querySelector<HTMLElement>(`[data-image="${image}"]`)?.focus(),
                      );
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div>
        <Button onClick={onAgain}>{text.again}</Button>
      </div>
    </div>
  );
}

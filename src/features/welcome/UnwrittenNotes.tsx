import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { ProblemHint } from '../auth/ProblemHint';
import { messages } from './messages';
import type { useDraftImport } from './use-draft-import';
import styles from './welcome.module.css';

const text = messages.apps;

/** Notes typed before signing up whose apps already had one, for the person to choose between. */
export function UnwrittenNotes({
  draft,
  onChosen,
}: {
  draft: ReturnType<typeof useDraftImport>;
  onChosen: () => void;
}) {
  const choose = async (one: ReturnType<typeof useDraftImport>['unwritten'][number], use: boolean) => {
    await draft.settle(one, use);
    onChosen();
  };

  return (
    <div className={styles.panelFields}>
      {draft.unwritten.map((one) => (
        <div key={one.app.id} className={styles.unwritten}>
          <Hint tone="warning">{text.noteKept(one.app.name)}</Hint>
          <p>{text.noteNow(one.kept)}</p>
          <p>{text.noteTyped(one.note)}</p>
          <div className={styles.actions}>
            <Button busy={draft.busy} onClick={() => void choose(one, true)}>
              {text.noteUse(one.app.name)}
            </Button>
            <Button busy={draft.busy} onClick={() => void choose(one, false)}>
              {text.noteDrop(one.app.name)}
            </Button>
          </div>
        </div>
      ))}
      {!draft.stuck && draft.error !== null && <ProblemHint error={draft.error} />}
    </div>
  );
}

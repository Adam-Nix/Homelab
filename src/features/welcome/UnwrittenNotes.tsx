import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { checkText } from '~/privacy/guard';
import { messages as privacyMessages } from '../privacy-check/messages';
import { ProblemHint } from '../auth/ProblemHint';
import { messages } from './messages';
import type { useDraftImport } from './use-draft-import';
import styles from './welcome.module.css';

const text = messages.apps;

function Warned({ note }: { note: string }) {
  const found = checkText(note);
  if (found.length === 0) return null;
  return (
    <Hint tone="warning">{privacyMessages.hint(privacyMessages.what(found.map((one) => one.kind)))}</Hint>
  );
}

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
          {/* Using it publishes it, so say first what it seems to give away. */}
          <Warned note={one.note} />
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

import { useState } from 'react';
import { TextArea } from '~/components/Field';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { checkText } from '~/privacy/guard';
import { ProblemHint } from '../auth/ProblemHint';
import { messages } from './messages';
import type { useDraftImport } from './use-draft-import';
import styles from './welcome.module.css';

const text = messages.apps;

/** The apps picked before signing up are not in yet: why, the notes to change, and the ways on. */
export function DraftHeld({ draft }: { draft: ReturnType<typeof useDraftImport> }) {
  const { privacy, busy } = draft;
  const { pending: all, allIn } = draft;
  const flagged = all.filter((item) => checkText(item.note).length > 0);
  // Held from the start, so that a field does not vanish while its note is being changed.
  const [first] = useState(() => {
    // The service can object to a note that looks fine here, and then any of them may be the one.
    const suspects = flagged.length > 0 || privacy.error === null ? flagged : all.filter((item) => item.note);
    return new Set(suspects.map((item) => item.index));
  });
  const shown = all.filter((item) => first.has(item.index) || flagged.includes(item));

  return (
    <div className={styles.panelFields}>
      <div role="alert">
        <Hint tone="error">
          {allIn ? text.draftNotesHeld : text.draftFailed} {privacy.error}
        </Hint>
        {draft.error !== null && <ProblemHint error={draft.error} />}
      </div>
      {shown.map(({ app, note, index }) => (
        <TextArea
          key={app.id}
          label={text.draftNote(app.name)}
          maxLength={280}
          value={note}
          onChange={(event) => draft.setNote(index, event.target.value)}
        />
      ))}
      <div className={styles.actions}>
        <Button busy={busy} onClick={() => void draft.retry()}>
          {allIn ? text.draftNotesRetry : text.draftRetry}
        </Button>
        {privacy.canSaveAnyway && (
          <Button busy={busy} onClick={() => void draft.saveAsTheyAre()}>
            {text.draftAsTheyAre}
          </Button>
        )}
        <Button busy={busy} onClick={() => void draft.withoutNotes()}>
          {allIn ? text.draftLeaveNotes : text.draftWithoutNotes}
        </Button>
      </div>
    </div>
  );
}

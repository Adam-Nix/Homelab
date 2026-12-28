import { type ReactNode, useId } from 'react';
import { finishNames, visibilityNames } from '~/messages/vocabulary';
import styles from './ConflictDialog.module.css';
import { describeHardware } from './describe-hardware';
import { compare, type Compared } from './compare-versions';
import { messages } from './messages';

const text = messages.conflict.differs;

/** What sets the two apart, in words, so nobody has to read both lists to find it. */
export default function Differences({ mine, theirs }: { mine: Compared; theirs: Compared }): ReactNode {
  const headingId = useId();
  const found = compare(mine, theirs);
  const named = (names: string[], line: (list: string) => string) =>
    names.length > 0 && line(names.join(', '));
  const machines = (list: Compared['hardware'], line: (list: string) => string) =>
    list.length > 0 && line(list.map(describeHardware).join('; '));
  const lines = [
    named(found.onlyMine, text.onlyMine),
    named(found.onlyTheirs, text.onlyTheirs),
    named(found.notes, text.notes),
    named(found.machines, text.machines),
    named(found.descriptions, text.descriptions),
    named(found.moved, text.moved),
    named(found.stoppedOnlyMine, text.stoppedOnlyMine),
    named(found.stoppedOnlyTheirs, text.stoppedOnlyTheirs),
    named(found.stoppedReasons, text.stoppedReasons),
    named(found.stoppedNotes, text.stoppedNotes),
    named(found.stoppedMovedTo, text.stoppedMovedTo),
    found.visibility &&
      text.either(
        messages.conflict.visibility,
        visibilityNames[mine.visibility],
        visibilityNames[theirs.visibility],
      ),
    found.finish &&
      text.either(messages.conflict.finish, finishNames[mine.finish], finishNames[theirs.finish]),
    machines(found.hardwareOnlyMine, text.hardwareOnlyMine),
    machines(found.hardwareOnlyTheirs, text.hardwareOnlyTheirs),
  ].filter((line) => line !== false);

  return (
    <section className={styles.differences} aria-labelledby={headingId}>
      <h3 id={headingId}>{text.title}</h3>
      {lines.length === 0 ? (
        <p>{text.nothing}</p>
      ) : (
        <ul>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

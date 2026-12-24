import type { Finish } from '~/api/contract/racks';
import { Choice } from '~/components/Field';
import { finishNames } from '~/messages/vocabulary';
import styles from './Home.module.css';
import { messages } from './messages';

/** The finishes anyone can use. The other two are unlocked by invitation. */
const open = ['charcoal', 'beige'] as const;

export function FinishChoice({ value, onChange }: { value: Finish; onChange: (finish: Finish) => void }) {
  return (
    <div className={styles.finish} data-needs-script>
      <Choice
        legend={messages.finish.legend}
        name="finish"
        value={value}
        options={open.map((finish) => ({ value: finish, label: finishNames[finish] }))}
        onChange={onChange}
      />
      <p className={styles.quiet}>{messages.finish.more}</p>
    </div>
  );
}

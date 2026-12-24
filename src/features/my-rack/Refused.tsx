import { useId } from 'react';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import type { Refusal } from '~/offline/rack-edit';
import styles from './panels.module.css';
import { messages } from './messages';
import { typedWords } from './typed-words';

const text = messages.sync;

interface RefusedProps {
  refusal: Refusal;
  /** What the button says, where dismissing does more than hide the message. */
  action?: string;
  onDismiss: () => void;
}

/** A change the service turned down after all, with the words it carried, until it is dismissed. */
export function Refused({ refusal, action = text.dismiss, onDismiss }: RefusedProps) {
  const id = useId();
  const words = typedWords(refusal);
  return (
    <div className={styles.panel}>
      <Hint tone="error" id={id}>
        {refusal.message}
      </Hint>
      {words.length > 0 && (
        <>
          <p>{text.wrote}</p>
          {words.map((one, index) => (
            <blockquote key={index} className={styles.words}>
              {one}
            </blockquote>
          ))}
        </>
      )}
      <div>
        <Button aria-describedby={id} onClick={onDismiss}>
          {action}
        </Button>
      </div>
    </div>
  );
}

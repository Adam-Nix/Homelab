import { useId } from 'react';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import type { Refusal } from '~/offline/rack-edit';
import styles from './panels.module.css';
import { messages } from './messages';
import { typedWords } from './typed-words';

const text = messages.sync;

/** A change the service turned down after all, with the words it carried, until it is dismissed. */
export function Refused({ refusal, onDismiss }: { refusal: Refusal; onDismiss: () => void }) {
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
          {text.dismiss}
        </Button>
      </div>
    </div>
  );
}

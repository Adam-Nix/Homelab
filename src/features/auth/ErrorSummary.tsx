import { type RefObject, useEffect, useRef } from 'react';
import { Icon } from '~/components/Icon';
import styles from './ErrorSummary.module.css';

export interface FieldError {
  /** The `name` of the control it is about. */
  name: string;
  message: string;
}

interface ErrorSummaryProps {
  errors: FieldError[];
  form: RefObject<HTMLFormElement | null>;
  /** Changes on each attempt, so focus comes back to the summary even if nothing else differs. */
  attempt: number;
}

/** Every problem with a long form in one place, taking focus, each linking to its field. */
export function ErrorSummary({ errors, form, attempt }: ErrorSummaryProps) {
  const box = useRef<HTMLDivElement>(null);
  const shown = errors.length > 0;
  useEffect(() => {
    if (shown) box.current?.focus();
  }, [shown, attempt]);

  if (!shown) return null;
  return (
    <div className={styles.summary} ref={box} tabIndex={-1} role="alert">
      <p>
        <Icon name="warning" size="s" />
        {errors.length === 1 ? 'Check one thing' : `Check ${errors.length} things`}
      </p>
      <ul role="list">
        {errors.map(({ name, message }) => (
          <li key={name}>
            <a
              href={`#${name}`}
              onClick={(event) => {
                event.preventDefault();
                const control = form.current?.elements.namedItem(name);
                if (control instanceof HTMLElement) control.focus();
              }}
            >
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

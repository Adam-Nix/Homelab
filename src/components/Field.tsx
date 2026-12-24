import { type ComponentProps, type ReactNode, createContext, useContext, useId } from 'react';
import styles from './Field.module.css';
import { Hint } from './Notice';

interface Shared {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

function useField({ hint, error }: Shared) {
  const id = useId();
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return {
    id,
    control: { id, 'aria-describedby': described || undefined, 'aria-invalid': error ? true : undefined },
  };
}

function Around({ id, label, hint, error, children }: Shared & { id: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {hint && <Hint id={`${id}-hint`}>{hint}</Hint>}
      {children}
      <FieldError id={id} error={error} />
    </div>
  );
}

/**
 * The messages an error summary is showing. It takes focus and reads them, so
 * the fields under it do not read the same ones again.
 */
export const SummarisedErrors = createContext<readonly string[]>([]);

/** Always on the page, so that a problem is read out when it turns up. */
function FieldError({ id, error }: { id: string; error?: string | null }) {
  const summarised = useContext(SummarisedErrors);
  return (
    <div className={styles.error} aria-live={error && summarised.includes(error) ? 'off' : 'polite'}>
      {error && (
        <Hint tone="error" id={`${id}-error`}>
          {error}
        </Hint>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...input
}: Shared & Omit<ComponentProps<'input'>, 'id' | 'className'>) {
  const { id, control } = useField({ label, hint, error });
  return (
    <Around id={id} label={label} hint={hint} error={error}>
      <input {...input} {...control} className={styles.control} />
    </Around>
  );
}

export function TextArea({
  label,
  hint,
  error,
  ...input
}: Shared & Omit<ComponentProps<'textarea'>, 'id' | 'className'>) {
  const { id, control } = useField({ label, hint, error });
  return (
    <Around id={id} label={label} hint={hint} error={error}>
      <textarea rows={3} {...input} {...control} className={styles.control} />
    </Around>
  );
}

export function SelectField({
  label,
  hint,
  error,
  children,
  ...input
}: Shared & Omit<ComponentProps<'select'>, 'id' | 'className'>) {
  const { id, control } = useField({ label, hint, error });
  return (
    <Around id={id} label={label} hint={hint} error={error}>
      <select {...input} {...control} className={styles.control}>
        {children}
      </select>
    </Around>
  );
}

interface ChoiceProps<T extends string> {
  legend: string;
  name: string;
  value: T | null;
  options: readonly { value: T; label: string; hint?: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  error?: string | null;
}

/** One choice from a short list, as native radio buttons. */
export function Choice<T extends string>({ legend, name, value, options, onChange, error }: ChoiceProps<T>) {
  const id = useId();
  return (
    <fieldset className={styles.field} aria-describedby={error ? `${id}-error` : undefined}>
      <legend>{legend}</legend>
      <div className={styles.options}>
        {options.map((option) => (
          <label key={option.value} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span>
              {option.label}
              {option.hint && <small>{option.hint}</small>}
            </span>
          </label>
        ))}
      </div>
      <FieldError id={id} error={error} />
    </fieldset>
  );
}

export function Checkbox({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & Omit<ComponentProps<'input'>, 'type' | 'className' | 'id'>) {
  return (
    <label className={styles.option}>
      <input {...input} type="checkbox" />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

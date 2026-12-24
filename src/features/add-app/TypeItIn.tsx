import { useState } from 'react';
import { Category, type AppRef } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { SelectField, TextField } from '~/components/Field';
import { SaveAnyway } from '~/features/privacy-check/PrivacyNotice';
import { focusError } from '~/features/privacy-check/focus';
import { usePrivacyCheck } from '~/features/privacy-check/use-privacy-check';
import { categoryNames } from '~/messages/vocabulary';
import styles from './AppPicker.module.css';
import { addInputFor, customApp } from './custom-app';
import { messages } from './messages';

const text = messages.custom;

interface TypeItInProps {
  initialName: string;
  onPick: (input: AddItem, app: AppRef) => void;
  onCancel: () => void;
  busy?: boolean;
}

/** For what the catalogue lacks. Works with no connection. */
export function TypeItIn({ initialName, onPick, onCancel, busy }: TypeItInProps) {
  const [name, setName] = useState(initialName.slice(0, 40));
  const [category, setCategory] = useState<Category>('other');
  const [summary, setSummary] = useState('');
  const [missing, setMissing] = useState(false);
  const privacy = usePrivacyCheck(name, summary);

  const send = (accept: true | undefined) => {
    const app = customApp(name, category, summary);
    onPick(addInputFor(app, accept), app);
  };

  const use = async (form: HTMLFormElement) => {
    if (!name.trim()) setMissing(true);
    else if (await privacy.save(send)) return;
    focusError(form);
  };

  return (
    <form
      className={styles.custom}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void use(event.currentTarget);
      }}
    >
      <fieldset>
        <legend>{text.legend}</legend>
        <TextField
          label={text.name}
          value={name}
          maxLength={40}
          required
          autoComplete="off"
          // The form appears because someone asked for it, so typing starts here.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setMissing(false);
          }}
          error={missing ? text.nameMissing : privacy.error}
          hint={privacy.hint}
        />
        <SelectField
          label={text.purpose}
          value={category}
          onChange={(event) => {
            const chosen = Category.options.find((option) => option === event.target.value);
            if (chosen) setCategory(chosen);
          }}
        >
          {Category.options.map((option) => (
            <option key={option} value={option}>
              {categoryNames[option]}
            </option>
          ))}
        </SelectField>
        <TextField
          label={text.summary}
          value={summary}
          maxLength={160}
          autoComplete="off"
          onChange={(event) => setSummary(event.target.value)}
        />
      </fieldset>
      <div className={styles.actions}>
        <Button type="submit" look="main" busy={busy}>
          {text.use}
        </Button>
        <SaveAnyway privacy={privacy} send={send} busy={busy} />
        <Button look="plain" onClick={onCancel}>
          {text.cancel}
        </Button>
      </div>
    </form>
  );
}

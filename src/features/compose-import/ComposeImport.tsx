import { useQueryClient } from '@tanstack/react-query';
import { type DragEvent, useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import { appConfig } from '~/app.config';
import { Button } from '~/components/Button';
import { TextArea } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { wholeCatalogue, appRefOf } from '~/features/add-app/catalogue';
import styles from './ComposeImport.module.css';
import { ImportReview, type Found } from './ImportReview';
import { matchImages } from './match';
import { type ImportError, messages } from './messages';
import { readImages } from './read-images';

export interface ComposeImportProps {
  ownAppIds: string[];
  /** Called with the apps the person ticked, top first. Nothing else ever leaves this component. */
  onConfirm: (apps: AppRef[]) => void;
  busy?: boolean;
  /** Text handed over by the system share sheet, to start with. */
  initialText?: string;
}

/** Turns a pasted compose file into a list of apps to confirm. Load it with `lazy()`. */
export default function ComposeImport({ ownAppIds, onConfirm, busy, initialText }: ComposeImportProps) {
  // The text only ever lives in the field itself, never in state.
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<ImportError | null>(null);
  const [reading, setReading] = useState(false);
  const client = useQueryClient();

  useEffect(() => {
    if (initialText && field.current) field.current.value = initialText;
  }, [initialText]);

  const empty = () => {
    if (field.current) field.current.value = '';
    if (picker.current) picker.current.value = '';
  };

  const read = async (file?: File) => {
    if (reading) return;
    setError(null);
    if (!file && !field.current?.value.trim()) {
      setError('empty');
      return;
    }
    if (file && file.size > appConfig.compose.maxBytes) {
      empty();
      setError('too-big');
      return;
    }
    setReading(true);
    try {
      // The app list comes first: if it cannot be had, the text stays where it is.
      const catalogue = await client.query(wholeCatalogue).catch(() => null);
      if (!catalogue) {
        setError('catalogue');
        return;
      }
      const reply = await (file ? file.text() : Promise.resolve(field.current?.value ?? ''))
        .then((text) => readImages(text))
        .catch(() => ({ ok: false, error: 'file' }) as const);
      empty();
      if (!reply.ok) {
        setError(reply.error);
        return;
      }
      const matched = matchImages(reply.images, catalogue);
      setFound({ apps: matched.found.map(appRefOf), unmatched: matched.unmatched });
    } finally {
      setReading(false);
    }
  };

  const drop = (event: DragEvent) => {
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    void read(file);
  };

  if (found) {
    return (
      <ImportReview
        found={found}
        ownAppIds={ownAppIds}
        busy={busy}
        onConfirm={onConfirm}
        onAgain={() => setFound(null)}
      />
    );
  }

  return (
    // Dropping is a shortcut for the "Choose a file" button below.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={styles.form} onDragOver={(event) => event.preventDefault()} onDrop={drop}>
      <TextArea
        ref={field}
        label={messages.field}
        hint={`${messages.privacy} ${messages.drop}`}
        error={error && messages.errors[error]}
        rows={10}
        // A spell checker or a restored page could keep what was pasted.
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
      />
      <div className={styles.actions}>
        <Button look="main" busy={reading} onClick={() => void read()}>
          {messages.find}
        </Button>
        <Button icon="documents" onClick={() => picker.current?.click()}>
          {messages.choose}
        </Button>
        <input
          ref={picker}
          type="file"
          accept=".yaml,.yml,text/yaml,application/yaml"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void read(file);
          }}
        />
      </div>
      <div role="status">{reading && <Hint>{messages.reading}</Hint>}</div>
    </div>
  );
}

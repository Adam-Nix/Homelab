import { useQueryClient } from '@tanstack/react-query';
import { type DragEvent, useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { Visibility } from '~/api/contract/racks';
import { appConfig } from '~/app.config';
import { Button } from '~/components/Button';
import { TextArea } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { useHydrated } from '~/components/hydration';
import { wholeCatalogue, appRefOf } from '~/features/add-app/catalogue';
import { focusError } from '~/features/privacy-check/focus';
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
  /** Called once the field holds that text, so that nothing else need keep it. */
  onFilled?: () => void;
  visibility: Visibility;
  onLinkOnly: () => void;
  /** The screen around this one already shows the note about public racks. */
  noted?: boolean;
}

/**
 * Turns a pasted compose file into a list of apps to confirm. A screen that only
 * sometimes shows it loads it with `lazy()`.
 */
export default function ComposeImport(props: ComposeImportProps) {
  const { ownAppIds, onConfirm, busy, initialText, onFilled } = props;
  // The text only ever lives in the field itself, never in state.
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<ImportError | null>(null);
  const [reading, setReading] = useState(false);
  const client = useQueryClient();
  const hydrated = useHydrated();
  const form = useRef<HTMLDivElement>(null);
  const startedAgain = useRef(false);

  // "Start again" goes with the list, so focus moves to the empty field.
  useEffect(() => {
    if (found || !startedAgain.current) return;
    startedAgain.current = false;
    field.current?.focus();
  }, [found]);

  useEffect(() => {
    if (!initialText || !field.current) return;
    field.current.value = initialText;
    onFilled?.();
  }, [initialText, onFilled]);

  const empty = () => {
    if (field.current) field.current.value = '';
    if (picker.current) picker.current.value = '';
  };

  const fail = (why: ImportError) => {
    setError(why);
    if (form.current) focusError(form.current);
  };

  const read = async (file?: File) => {
    if (reading) return;
    setError(null);
    if (!file && !field.current?.value.trim()) {
      fail('empty');
      return;
    }
    if (file && file.size > appConfig.compose.maxBytes) {
      empty();
      fail('too-big');
      return;
    }
    setReading(true);
    try {
      // The app list comes first: if it cannot be had, the text stays where it is.
      const catalogue = await client.query(wholeCatalogue).catch(() => null);
      if (!catalogue) {
        fail('catalogue');
        return;
      }
      const reply = await (file ? file.text() : Promise.resolve(field.current?.value ?? ''))
        .then((text) => readImages(text))
        .catch(() => ({ ok: false, error: 'file' }) as const);
      if (!reply.ok && reply.error === 'no-reader') {
        // The same file can be chosen again.
        if (picker.current) picker.current.value = '';
        fail('no-reader');
        return;
      }
      empty();
      if (!reply.ok) {
        fail(reply.error);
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
        visibility={props.visibility}
        onLinkOnly={props.onLinkOnly}
        noted={props.noted}
        onAgain={() => {
          startedAgain.current = true;
          setFound(null);
        }}
      />
    );
  }

  return (
    // Dropping is a shortcut for the "Choose a file" button below.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div ref={form} className={styles.form} onDragOver={(event) => event.preventDefault()} onDrop={drop}>
      <TextArea
        ref={field}
        label={messages.field}
        hint={`${messages.privacy} ${messages.drop}`}
        error={error && messages.errors[error]}
        rows={10}
        // Text pasted before the script has taken over could be lost.
        readOnly={!hydrated}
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

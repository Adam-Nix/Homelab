import { type ReactNode, useState } from 'react';
import { StopReason } from '~/api/contract/catalogue';
import type { RackItem, StoppedItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { SelectField, TextField } from '~/components/Field';
import { useCatalogue } from '~/features/add-app/catalogue';
import { SaveAnyway } from '~/features/privacy-check/PrivacyNotice';
import { focusError } from '~/features/privacy-check/focus';
import { usePrivacyCheck } from '~/features/privacy-check/use-privacy-check';
import { reasonNames } from '~/messages/vocabulary';
import type { EditOutcome, MyRackState } from '~/offline/rack-edit';
import styles from './panels.module.css';
import { messages } from './messages';
import { useEdit } from './use-edit';

const text = messages.reason;

interface ReasonFormProps {
  stopped: StoppedItem;
  state: MyRackState;
  onSaved: (outcome: EditOutcome) => void;
  /** Buttons beside "Save reason", such as Skip and Undo. */
  children: ReactNode;
}

/** Why you stopped using something. Every part of it is optional. */
export function ReasonForm({ stopped, state, onSaved, children }: ReasonFormProps) {
  // Only what the person has changed, so that the rest follows the rack.
  const [picked, setPicked] = useState<{ reason?: StopReason | ''; note?: string; movedTo?: string }>({});
  const { reason = stopped.reason ?? '', note = stopped.note, movedTo = stopped.movedTo?.id ?? '' } = picked;
  const set = (next: typeof picked) => setPicked((now) => ({ ...now, ...next }));
  const privacy = usePrivacyCheck(note);
  const { run, busy } = useEdit(state);

  const send = async (accept: true | undefined) => {
    const input = {
      reason: reason || null,
      note: note.trim(),
      movedToAppId: movedTo || null,
      acceptPrivacyWarning: accept,
    };
    const outcome = await run({ kind: 'reason', stoppedId: stopped.id, input }, text.failed);
    if (outcome) onSaved(outcome);
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const { currentTarget } = event;
        void privacy.save(send).then((saved) => saved || focusError(currentTarget));
      }}
    >
      <SelectField
        label={text.label}
        value={reason}
        onChange={(event) =>
          set({ reason: StopReason.options.find((one) => one === event.target.value) ?? '' })
        }
      >
        <option value="">{text.none}</option>
        {StopReason.options.map((one) => (
          <option key={one} value={one}>
            {reasonNames[one]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={text.note}
        value={note}
        maxLength={280}
        onChange={(event) => set({ note: event.target.value })}
        hint={privacy.hint}
        error={privacy.error}
      />
      <MovedTo
        value={movedTo}
        onChange={(id) => set({ movedTo: id })}
        items={state.rack.items}
        stopped={stopped}
      />
      <div className={styles.actions}>
        <Button type="submit" look="main" busy={busy}>
          {text.save}
        </Button>
        <SaveAnyway privacy={privacy} send={send} busy={busy} />
        {children}
      </div>
    </form>
  );
}

interface MovedToProps {
  value: string;
  onChange: (id: string) => void;
  items: RackItem[];
  stopped: StoppedItem;
}

/** Apps in your rack come first, as the likeliest replacements. */
function MovedTo({ value, onChange, items, stopped }: MovedToProps) {
  const catalogue = useCatalogue().data ?? [];
  const mine = items.map((item) => item.app).filter((app) => app.id !== stopped.app.id);
  const taken = new Set([stopped.app.id, ...mine.map((app) => app.id)]);
  const others = catalogue.filter((app) => !taken.has(app.id));
  // Keeps an earlier choice on the list while the catalogue is away.
  const earlier = stopped.movedTo;
  const missing = earlier && ![...mine, ...others].some((app) => app.id === earlier.id);
  return (
    <SelectField label={text.movedTo} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{text.nowhere}</option>
      {missing && <option value={earlier.id}>{earlier.name}</option>}
      {mine.length > 0 && <Group label={text.inRack} apps={mine} />}
      {others.length > 0 && <Group label={text.others} apps={others} />}
    </SelectField>
  );
}

function Group({ label, apps }: { label: string; apps: { id: string; name: string }[] }) {
  return (
    <optgroup label={label}>
      {apps.map((app) => (
        <option key={app.id} value={app.id}>
          {app.name}
        </option>
      ))}
    </optgroup>
  );
}

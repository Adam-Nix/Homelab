import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Beside } from '~/components/Beside';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { TextArea } from '~/components/Field';
import { Icon } from '~/components/Icon';
import { Hint } from '~/components/Notice';
import { useToasts } from '~/components/Toasts';
import type { DraftRack } from '~/features/draft/draft-rack';
import { type DraftAction, type Move, draftReducer } from '~/features/draft/draft-reducer';
import { Drawer } from '~/features/rack/UnitDetails';
import { categoryNames } from '~/messages/vocabulary';
import { checkText } from '~/privacy/guard';
import styles from './UnitEditor.module.css';
import { messages } from './messages';

const text = messages.editor;

interface UnitEditorProps {
  id: string;
  draft: DraftRack;
  appId: string;
  phone: boolean;
  change: (action: DraftAction) => void;
  onClose: () => void;
}

/** One app's drawer: where it sits, why it is there, and taking it out. */
export default function UnitEditor({ id, draft, appId, phone, change, onClose }: UnitEditorProps) {
  const index = draft.items.findIndex((item) => item.app.id === appId);
  const beside = useRef<HTMLDivElement>(null);
  // Beside the rack, focus follows the drawer out. A sheet manages its own.
  useEffect(() => {
    // The drawer stays on screen by itself, so focusing it must not move the page.
    beside.current?.querySelector('h2')?.focus({ preventScroll: true });
    // Where it is stacked under the rack instead, this brings it into view.
    beside.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const item = draft.items[index];
  if (!item) return null;
  const body: ReactNode = <Body draft={draft} index={index} change={change} onClose={onClose} item={item} />;
  return phone ? (
    <Dialog shape="sheet" title={item.app.name} onClose={onClose}>
      <div id={id}>{body}</div>
    </Dialog>
  ) : (
    <Beside boxRef={beside}>
      <Drawer id={id} title={item.app.name} onClose={onClose}>
        {body}
      </Drawer>
    </Beside>
  );
}

interface BodyProps {
  draft: DraftRack;
  item: DraftRack['items'][number];
  index: number;
  change: (action: DraftAction) => void;
  onClose: () => void;
}

function Body({ draft, item, index, change, onClose }: BodyProps) {
  const { app } = item;
  const { say } = useToasts();
  const [moved, setMoved] = useState('');
  const total = draft.items.length;
  const movesId = useId();

  const move = (to: Move) => {
    const action = { type: 'move', id: app.id, to } as const;
    const position = draftReducer(draft, action).items.findIndex((one) => one.app.id === app.id);
    if (position === index) return;
    change(action);
    setMoved(text.moved(app.name, position + 1, total));
  };

  const remove = () => {
    change({ type: 'remove', id: app.id });
    onClose();
    say(text.removed(app.name), {
      undo: () => {
        change({ type: 'restore', item, index });
        say(text.restored(app.name));
      },
    });
  };

  return (
    <div className={styles.editor}>
      <p className={styles.purpose}>
        <Icon name={app.category} size="s" />
        {categoryNames[app.category]}
      </p>
      {app.summary && <p>{app.summary}</p>}
      <div role="group" aria-labelledby={movesId} className={styles.moves}>
        <span id={movesId}>{text.moves}</span>
        <Button icon="up" aria-disabled={index === 0} onClick={() => move('up')}>
          {text.up}
        </Button>
        <Button icon="down" aria-disabled={index === total - 1} onClick={() => move('down')}>
          {text.down}
        </Button>
        <Button icon="top" aria-disabled={index === 0} onClick={() => move('top')}>
          {text.top}
        </Button>
      </div>
      <p role="status" className={styles.status}>
        {moved}
      </p>
      <NoteForm note={item.note} onSave={(note) => change({ type: 'note', id: app.id, note })} />
      <div className={styles.remove}>
        <Button look="danger" icon="remove" onClick={remove}>
          {text.remove}
        </Button>
      </div>
    </div>
  );
}

function NoteForm({ note, onSave }: { note: string; onSave: (note: string) => void }) {
  const [value, setValue] = useState(note);
  const [state, setState] = useState<'idle' | 'warned' | 'blocked' | 'saved'>('idle');

  return (
    <form
      className={styles.note}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const found = checkText(value);
        if (found.some((one) => one.severity === 'block')) setState('blocked');
        else if (found.length > 0 && state !== 'warned') setState('warned');
        else {
          onSave(value.trim());
          setState('saved');
        }
      }}
    >
      <TextArea
        label={text.note}
        value={value}
        maxLength={280}
        error={state === 'blocked' ? text.secret : null}
        onChange={(event) => {
          setValue(event.target.value);
          setState('idle');
        }}
      />
      <div role="status">
        {state === 'warned' && <Hint tone="warning">{text.private}</Hint>}
        {state === 'saved' && <Hint>{text.saved}</Hint>}
      </div>
      <div>
        <Button type="submit">{state === 'warned' ? text.saveAnyway : text.save}</Button>
      </div>
    </form>
  );
}

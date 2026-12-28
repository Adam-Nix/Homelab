import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import type { Finish, Hardware, RackItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Hosts } from '~/features/rack/Rack';
import rack from '~/features/rack/Rack.module.css';
import { messages as rackMessages } from '~/features/rack/messages';
import { faceFor, isNew } from '~/features/rack/rack-item';
import { categoryNames } from '~/messages/vocabulary';
import { appKey } from '~/offline/identity';
import styles from './RackEditor.module.css';
import { messages } from './messages';
import { type Move, destination, focusAfter, moveTo } from './move';
import { useDrag } from './use-drag';

const text = messages.unit;
/** A rack this short would not look like one. */
const minimumUnits = 4;
const moves = ['up', 'down', 'top'] as const;

interface RackEditorProps {
  label: string;
  items: RackItem[];
  hardware: Hardware[];
  finish: Finish;
  /** The open unit, by `appKey`, which stays the same when a new app gets its real id. */
  openKey: string | null;
  detailsId: string;
  now: number;
  onToggle: (key: string) => void;
  onReorder: (itemIds: string[]) => void;
  /** Shown in the slot an app was just taken from. */
  gap?: { index: number; content: ReactNode } | null;
  /** Whether changes have reached the service, shown on the row above the rack. */
  status?: ReactNode;
  /** The machine this is, where there is a rack for each. */
  machine?: string;
}

/** Your own rack: the same drawing, with the means to change it on every unit. */
export function RackEditor(props: RackEditorProps) {
  const { label, items, hardware, finish, openKey, detailsId, now, gap, status } = props;
  // Move buttons take room, so they only show while someone is changing the order.
  const [ordering, setOrdering] = useState(false);
  const [said, setSaid] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const refocus = useRef<{ key: string; move: Move; position: number; top: number } | null>(null);

  const rowOf = (key: string) => list.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);

  // Moving a row can drop focus, so it is put back once the new order is on screen.
  useLayoutEffect(() => {
    const wanted = refocus.current;
    const item = wanted && items[wanted.position];
    if (!wanted || !item || appKey(item.app) !== wanted.key) return;
    refocus.current = null;
    const row = rowOf(wanted.key);
    if (!row) return;
    // The page follows the row, so that the pressed button stays under the finger.
    const moved = row.getBoundingClientRect().top - wanted.top;
    if (moved !== 0) window.scrollBy(0, moved);
    row.querySelector<HTMLElement>(`[data-move="${wanted.move}"]`)?.focus({ preventScroll: true });
  }, [items]);

  const place = (from: number, to: number, pressed?: Move) => {
    const item = items[from];
    if (!item || to < 0 || to >= items.length || to === from) return;
    if (pressed) {
      const key = appKey(item.app);
      const top = rowOf(key)?.getBoundingClientRect().top ?? 0;
      refocus.current = { key, move: focusAfter(pressed, to, items.length), position: to, top };
    }
    setSaid(text.moved(item.app.name, to + 1, items.length));
    props.onReorder(moveTo(items, from, to).map((one) => one.id));
  };
  const drag = useDrag(place);

  const rows = items.map((item, index) => {
    const key = appKey(item.app);
    return (
      <li key={key} className={styles.row} data-key={key} data-index={index} data-drag={drag.state(index)}>
        {ordering && (
          <span className={styles.grip} title={text.drag} aria-hidden="true" {...drag.handle(index)}>
            <Icon name="grip" />
          </span>
        )}
        <button
          type="button"
          className={`${rack.unit} ${styles.unit}`}
          data-unit={key}
          aria-expanded={key === openKey}
          aria-controls={key === openKey ? detailsId : undefined}
          onClick={() => props.onToggle(key)}
          data-needs-script
        >
          <span className={rack.tab} data-cable={item.app.cable} />
          <Icon name={item.app.category} />
          <span className={rack.name}>
            {item.app.name}
            <span className="visuallyHidden">
              {rackMessages.unit.position(categoryNames[item.app.category], index + 1, items.length)}
              {item.note && rackMessages.unit.hasNote}
            </span>
          </span>
          {isNew(item, now) && <span className={`${rack.new} ${styles.new}`}>{rackMessages.unit.isNew}</span>}
          <span className={`${rack.face} ${styles.face}`} data-face={faceFor(item.app.category)} />
          <span className={rack.lamp} data-lit={item.note ? true : undefined} />
        </button>
        {ordering && (
          <div className={styles.controls} role="group" aria-label={text.controls(item.app.name)}>
            {moves.map((move) => {
              const stuck = move === 'down' ? index === items.length - 1 : index === 0;
              return (
                <Button
                  key={move}
                  look="plain"
                  icon={move}
                  iconOnly
                  data-move={move}
                  aria-disabled={stuck || undefined}
                  onClick={() => place(index, destination(move, index), move)}
                >
                  {text[move](item.app.name)}
                </Button>
              );
            })}
          </div>
        )}
      </li>
    );
  });
  if (gap) {
    rows.splice(
      Math.min(gap.index, rows.length),
      0,
      <li key="gap" className={styles.gap}>
        {gap.content}
      </li>,
    );
  }

  return (
    <div className={styles.whole}>
      <div className={styles.tools}>
        {status}
        {items.length > 1 && (
          <Button icon={ordering ? 'check' : 'grip'} onClick={() => setOrdering(!ordering)} data-needs-script>
            {ordering ? text.done : text.order}
            {props.machine && <span className="visuallyHidden">{text.onMachine(props.machine)}</span>}
          </Button>
        )}
      </div>
      <div
        className={`${rack.rack} ${styles.editor}`}
        data-finish={finish}
        data-order={ordering || undefined}
      >
        {rows.length > 0 && (
          <ol role="list" aria-label={label} className={rack.units} ref={list}>
            {rows}
          </ol>
        )}
        {Array.from({ length: Math.max(0, minimumUnits - rows.length) }, (_, index) => (
          <div key={index} className={rack.blank} aria-hidden="true" />
        ))}
        <Hosts hardware={hardware} />
        <p role="status" className="visuallyHidden">
          {said}
        </p>
      </div>
    </div>
  );
}

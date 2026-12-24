import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import type { Finish, Hardware, RackItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Hosts } from '~/features/rack/Rack';
import rack from '~/features/rack/Rack.module.css';
import { messages as rackMessages } from '~/features/rack/messages';
import { faceFor, isNew } from '~/features/rack/rack-item';
import { categoryNames } from '~/messages/vocabulary';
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
  openId: string | null;
  detailsId: string;
  now: number;
  onToggle: (id: string) => void;
  onReorder: (itemIds: string[]) => void;
  onRemove: (item: RackItem, index: number) => void;
  /** Shown in the slot an app was just taken from. */
  gap?: { index: number; content: ReactNode } | null;
}

/** Your own rack: the same drawing, with the means to change it on every unit. */
export function RackEditor(props: RackEditorProps) {
  const { label, items, hardware, finish, openId, detailsId, now, gap } = props;
  const [said, setSaid] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const refocus = useRef<{ id: string; move: Move; position: number } | null>(null);

  // Moving a row can drop focus, so it is put back once the new order is on screen.
  useLayoutEffect(() => {
    const wanted = refocus.current;
    if (!wanted || items[wanted.position]?.id !== wanted.id) return;
    refocus.current = null;
    list.current
      ?.querySelector<HTMLElement>(`[data-move="${wanted.move}"][data-id="${CSS.escape(wanted.id)}"]`)
      ?.focus();
  }, [items]);

  const place = (from: number, to: number, pressed?: Move) => {
    const item = items[from];
    if (!item || to < 0 || to >= items.length || to === from) return;
    if (pressed) {
      refocus.current = { id: item.id, move: focusAfter(pressed, to, items.length), position: to };
    }
    setSaid(text.moved(item.app.name, to + 1, items.length));
    props.onReorder(moveTo(items, from, to).map((one) => one.id));
  };
  const drag = useDrag(place);

  const rows = items.map((item, index) => (
    <li key={item.id} className={styles.row} data-index={index} data-drag={drag.state(index)}>
      <button
        type="button"
        className={`${rack.unit} ${styles.unit}`}
        data-unit={item.id}
        aria-expanded={item.id === openId}
        aria-controls={item.id === openId ? detailsId : undefined}
        onClick={() => props.onToggle(item.id)}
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
        {isNew(item, now) && <span className={rack.new}>{rackMessages.unit.isNew}</span>}
        <span className={`${rack.face} ${styles.face}`} data-face={faceFor(item.app.category)} />
        <span className={rack.lamp} data-lit={item.note ? true : undefined} />
      </button>
      <div className={styles.controls} role="group" aria-label={text.controls(item.app.name)}>
        <span className={styles.grip} title={text.drag} aria-hidden="true" {...drag.handle(index)}>
          <Icon name="grip" />
        </span>
        {moves.map((move) => {
          const stuck = move === 'down' ? index === items.length - 1 : index === 0;
          return (
            <Button
              key={move}
              look="plain"
              icon={move}
              iconOnly
              data-move={move}
              data-id={item.id}
              data-needs-script
              aria-disabled={stuck || undefined}
              onClick={() => place(index, destination(move, index), move)}
            >
              {text[move](item.app.name)}
            </Button>
          );
        })}
        <Button
          look="plain"
          icon="remove"
          iconOnly
          data-needs-script
          onClick={() => props.onRemove(item, index)}
        >
          {text.remove(item.app.name)}
        </Button>
      </div>
    </li>
  ));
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
    <div className={`${rack.rack} ${styles.editor}`} data-finish={finish}>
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
  );
}

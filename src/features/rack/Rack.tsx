import type { ReactNode } from 'react';
import type { Finish, Hardware, RackItem } from '~/api/contract/racks';
import { Icon } from '~/components/Icon';
import { categoryNames, hardwareNames, systemNames } from '~/messages/vocabulary';
import styles from './Rack.module.css';
import { messages } from './messages';
import { faceFor, isNew, itemKey } from './rack-item';

export interface RackProps {
  /** Read out as the list's name. */
  label: string;
  items: RackItem[];
  hardware: Hardware[];
  finish: Finish;
  openKey: string | null;
  /** The element that shows the open unit's details. */
  detailsId: string;
  onToggle: (key: string) => void;
  /** Taken as the current time, so the server and browser agree on what is new. */
  now: number;
  /** The private link's key, kept when a unit opens without script. */
  linkKey?: string;
  /** Fills the first empty slot, for example with a button to add an app. */
  slot?: ReactNode;
  /** How many units high it is at least. */
  least?: number;
}

/** A rack this short would not look like one, so blank panels make up the height. */
const minimumUnits = 6;

/**
 * Someone's server, drawn as a rack. Newest apps are at the top and the
 * hardware sits at the bottom, where the heavy machines go.
 */
export function Rack({
  label,
  items,
  hardware,
  finish,
  openKey,
  detailsId,
  onToggle,
  now,
  linkKey,
  slot,
  least = minimumUnits,
}: RackProps) {
  const blanks = Math.max(0, least - items.length - (slot ? 1 : 0));
  return (
    // A plain form, so a unit opens by reloading the page if the script has not arrived yet.
    // The fragment then lands on the details, which on a phone are far below the rack.
    <form method="get" action="#opened" className={styles.rack} data-finish={finish}>
      {linkKey && <input type="hidden" name="key" value={linkKey} />}
      {slot}
      {items.length > 0 && (
        <ol role="list" aria-label={label} className={styles.units}>
          {items.map((item, index) => (
            <Unit
              key={item.id}
              item={item}
              index={index}
              total={items.length}
              open={itemKey(item) === openKey}
              detailsId={detailsId}
              onToggle={onToggle}
              isNew={isNew(item, now)}
            />
          ))}
        </ol>
      )}
      {Array.from({ length: blanks }, (_, index) => (
        <div key={index} className={styles.blank} aria-hidden="true" />
      ))}
      <Hosts hardware={hardware} />
    </form>
  );
}

interface UnitProps {
  item: RackItem;
  index: number;
  total: number;
  open: boolean;
  isNew: boolean;
  detailsId: string;
  onToggle: (key: string) => void;
}

function Unit({ item, index, total, open, isNew: fresh, detailsId, onToggle }: UnitProps) {
  const { app, note } = item;
  const key = itemKey(item);
  const category = categoryNames[app.category];
  return (
    <li>
      <button
        type="submit"
        name={open ? undefined : 'app'}
        value={key}
        data-unit={key}
        className={styles.unit}
        aria-expanded={open}
        aria-controls={open ? detailsId : undefined}
        onClick={(event) => {
          event.preventDefault();
          onToggle(key);
        }}
      >
        <span className={styles.tab} data-cable={app.cable} />
        <Icon name={app.category} />
        <span className={styles.name}>
          {app.name}
          <span className="visuallyHidden">
            {messages.unit.position(category, index + 1, total)}
            {note && messages.unit.hasNote}
          </span>
        </span>
        {fresh && <span className={styles.new}>{messages.unit.isNew}</span>}
        <span className={styles.purpose} aria-hidden="true">
          {category}
        </span>
        <span className={styles.face} data-face={faceFor(app.category)} />
        <span className={styles.lamp} data-lit={note ? true : undefined} />
      </button>
    </li>
  );
}

export function Hosts({ hardware }: { hardware: Hardware[] }) {
  if (hardware.length === 0) return null;
  return (
    <ul role="list" aria-label={messages.hardware} className={styles.hosts}>
      {hardware.map((host) => (
        <li key={host.id} className={styles.host}>
          <strong>{host.name ?? systemNames[host.system]}</strong>
          <span className={styles.spec}>
            {[
              host.name && systemNames[host.system],
              hardwareNames[host.kind],
              host.memoryGb === null ? null : messages.memory(host.memoryGb),
              host.storageTb === null ? null : messages.storage(host.storageTb),
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
          <span className={styles.bays} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}

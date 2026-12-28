import { type ReactNode, useId } from 'react';
import { apps } from '~/messages/plural';
import styles from './ByMachine.module.css';
import { Rack, type RackProps } from './Rack';
import { type MachineGroup, byMachine } from './by-machine';

/** One rack for each machine. */
export default function ByMachine(props: RackProps) {
  return byMachine(props.hardware, props.items)?.map((group) => (
    <Machine key={group.id} group={group}>
      <Rack
        {...props}
        label={`${group.label}, ${apps(group.items.length)}`}
        items={group.items}
        hardware={group.hardware}
        least={3}
      />
    </Machine>
  ));
}

/** The heading over one machine's rack. */
export function Machine({ group, children }: { group: MachineGroup; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.machine} aria-labelledby={id}>
      <h2 id={id}>
        {group.label} <small>{apps(group.items.length)}</small>
      </h2>
      {children}
    </section>
  );
}

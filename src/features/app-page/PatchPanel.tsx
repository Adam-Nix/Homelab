import { Link } from 'react-router';
import type { AppRef, Related } from '~/api/contract/catalogue';
import { CableTab } from '../explore/CableTab';
import styles from './PatchPanel.module.css';
import { messages } from './messages';

type Moves = Extract<Related, { status: 'ok' }>;

/**
 * Cables from one column of ports to another. Drawn from the numbers but only
 * decoration: the lists beside it say everything.
 */
function Cables({ apps, towards }: { apps: AppRef[]; towards: 'here' | 'away' }) {
  const height = apps.length * 10;
  const middle = height / 2;
  return (
    <svg
      className={styles.cables}
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {apps.map((app, index) => {
        const port = index * 10 + 5;
        const [start, end] = towards === 'here' ? [port, middle] : [middle, port];
        const run = `M0 ${start}C50 ${start} 50 ${end} 100 ${end}`;
        return (
          <g key={app.id} data-cable={app.cable}>
            {/* A dark sleeve under the colour, so pale cables show on a white panel. */}
            <path className={styles.sleeve} d={run} />
            <path className={styles.core} d={run} />
          </g>
        );
      })}
    </svg>
  );
}

interface SideProps {
  side: 'from' | 'to';
  title: string;
  moves: Moves;
  note: string;
}

function Side({ side, title, moves, note }: SideProps) {
  return (
    <div className={styles.side} data-side={side}>
      <h4>{title}</h4>
      {moves.items.length === 0 ? (
        <p>{messages.figures.nothing}</p>
      ) : (
        <ul role="list" aria-label={title} className={styles.ports}>
          {moves.items.map(({ app, racks }) => (
            <li key={app.id}>
              <CableTab cable={app.cable} />
              <span>
                {app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : app.name}
                <small>{messages.figures.moveCount(racks)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>{note}</p>
    </div>
  );
}

interface PatchPanelProps {
  name: string;
  from: Moves | null;
  to: Moves | null;
}

export function PatchPanel({ name, from, to }: PatchPanelProps) {
  const text = messages.figures;
  return (
    <div className={styles.panel} data-sides={from && to ? 'both' : from ? 'from' : 'to'}>
      {from && (
        <>
          <Side side="from" title={text.movedFrom} moves={from} note={text.moveBasis.from(from.basis)} />
          <Cables apps={from.items.map((item) => item.app)} towards="here" />
        </>
      )}
      <p className={styles.this}>{name}</p>
      {to && (
        <>
          <Cables apps={to.items.map((item) => item.app)} towards="away" />
          <Side side="to" title={text.movedTo} moves={to} note={text.moveBasis.to(to.basis)} />
        </>
      )}
    </div>
  );
}

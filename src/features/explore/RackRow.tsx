import { Link } from 'react-router';
import type { RackSummary } from '~/api/contract/racks';
import { CableTab } from './CableTab';
import styles from './RackRow.module.css';
import { hardwareLine } from './hardware-line';
import { messages } from './messages';

/** How many cable tabs a small rack shows before it says how many are left. */
const shown = 6;

/** A rack drawn small enough to read a page of them. */
export function RackRow({ rack, viewer }: { rack: RackSummary; viewer: string | null }) {
  const { owner, bio, finish, hardware, appCount, topApps, sharedWithYou } = rack;
  const text = messages.row;
  const left = appCount - Math.min(topApps.length, shown);
  return (
    <li className={styles.row}>
      <div className={styles.inner}>
        <div className={styles.who}>
          <h3>
            <Link to={`/@${owner.handle}`}>{owner.displayName}</Link>
          </h3>
          <p className={styles.facts}>
            <span>{text.appCount(appCount)}</span>
            {viewer && viewer !== owner.handle && (
              <span className={styles.common}>{text.inCommon(sharedWithYou)}</span>
            )}
          </p>
          {bio && <p className={styles.bio}>{bio}</p>}
          {owner.sample && <p className={styles.sample}>{text.sample}</p>}
        </div>
        <div className={styles.rack} data-finish={finish}>
          {topApps.length > 0 ? (
            <ul role="list" aria-label={text.topApps(owner.displayName)} className={styles.units}>
              {topApps.slice(0, shown).map((app) => (
                <li key={app.id} className={styles.unit}>
                  <CableTab cable={app.cable} />
                  <span>{app.name}</span>
                </li>
              ))}
              {left > 0 && <li className={styles.rest}>{text.more(left)}</li>}
            </ul>
          ) : (
            <p className={styles.rest}>{text.noApps}</p>
          )}
          {hardware.map((host) => (
            <p key={host.id} className={styles.host}>
              {hardwareLine(host)}
            </p>
          ))}
        </div>
      </div>
    </li>
  );
}

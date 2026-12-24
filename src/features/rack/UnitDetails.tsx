import { useId } from 'react';
import { Link } from 'react-router';
import type { Rack, RackItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Time } from '~/components/Time';
import { WantButton } from '~/features/wants/WantButton';
import { categoryNames } from '~/messages/vocabulary';
import styles from './UnitDetails.module.css';
import { messages } from './messages';

const text = messages.details;

/** What the drawer of one unit holds. The heading comes from the panel or sheet around it. */
export function UnitDetails({ item, rack }: { item: RackItem; rack: Rack }) {
  const { app, note, creditedTo } = item;
  const { viewer, owner } = rack;
  return (
    <div className={styles.details}>
      <p className={styles.purpose}>
        <Icon name={app.category} size="s" />
        {categoryNames[app.category]}
      </p>
      <p>{app.summary}</p>
      {note && (
        <figure className={styles.note}>
          <figcaption>{text.whyLabel}</figcaption>
          <blockquote>{note}</blockquote>
        </figure>
      )}
      <dl className={styles.facts}>
        <div>
          <dt>{text.added}</dt>
          <dd>
            <Time iso={item.addedAt} />
          </dd>
        </div>
        {creditedTo && (
          <div>
            <dt>{text.credit}</dt>
            <dd>
              <Link to={`/@${creditedTo.handle}`}>{creditedTo.displayName}</Link>
            </dd>
          </div>
        )}
      </dl>
      <div className={styles.actions}>
        {app.slug && !viewer.isOwner && !viewer.ownAppIds.includes(app.id) && (
          <WantButton app={app} wanted={viewer.wantedAppIds.includes(app.id)} from={owner.handle} />
        )}
        {!viewer.isOwner && viewer.ownAppIds.includes(app.id) && (
          <p className={styles.yours}>
            <Icon name="check" />
            {text.yours}
          </p>
        )}
        {app.slug ? <Link to={`/apps/${app.slug}`}>{text.appPage(app.name)}</Link> : <p>{text.custom}</p>}
      </div>
    </div>
  );
}

interface DrawerProps {
  id: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

/** The drawer as it looks beside the rack, when there is room for it. */
export function Drawer({ id, title, onClose, children }: DrawerProps) {
  const headingId = useId();
  return (
    // Escape closes the drawer from anywhere inside it; the close button does the same.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      id={id}
      className={styles.drawer}
      aria-labelledby={headingId}
      data-print="hide"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className={styles.header}>
        <h2 id={headingId} tabIndex={-1}>
          {title}
        </h2>
        <Button look="plain" icon="close" iconOnly onClick={onClose} data-needs-script>
          {text.close}
        </Button>
      </header>
      {children}
    </section>
  );
}

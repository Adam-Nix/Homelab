import { Link } from 'react-router';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { Icon } from '~/components/Icon';
import { categoryNames, hardwareNames, sizeNames } from '~/messages/vocabulary';
import styles from './ActiveFilters.module.css';
import { type FilterName, type Filters, activeFilters, explorePath, without } from './filters';
import { messages } from './messages';

/** How a filter in use reads, for its chip and for the empty state. */
export function filterLabel(filters: Filters, name: FilterName, apps: CatalogueApp[]) {
  const { chip } = messages;
  const { q, app, hardware, size, purpose } = filters;
  if (name === 'q') return chip.q(q ?? '');
  if (name === 'app') return chip.app(apps.find((one) => one.slug === app)?.name ?? app ?? '');
  if (name === 'hardware') return hardware ? chip.hardware(hardwareNames[hardware]) : '';
  if (name === 'size') return size ? chip.size(sizeNames[size]) : '';
  return purpose ? chip.purpose(categoryNames[purpose]) : '';
}

interface ActiveFiltersProps {
  filters: Filters;
  apps: CatalogueApp[];
  /** Called when a chip is about to take itself away, so focus can be moved. */
  onRemove: () => void;
}

/** Each filter in use as a link to the same search without it, so it works without script. */
export function ActiveFilters({ filters, apps, onRemove }: ActiveFiltersProps) {
  const active = activeFilters(filters);
  if (active.length === 0) return null;
  return (
    <ul role="list" aria-label={messages.active} className={styles.chips}>
      {active.map((name) => {
        const label = filterLabel(filters, name, apps);
        return (
          <li key={name}>
            <Link
              to={explorePath(without(filters, name))}
              className={styles.chip}
              aria-label={messages.remove(label)}
              preventScrollReset
              onClick={onRemove}
            >
              <span>{label}</span>
              <Icon name="close" size="s" />
            </Link>
          </li>
        );
      })}
      <li>
        <Link to="/explore" className={styles.clear} preventScrollReset onClick={onRemove}>
          {messages.clear}
        </Link>
      </li>
    </ul>
  );
}

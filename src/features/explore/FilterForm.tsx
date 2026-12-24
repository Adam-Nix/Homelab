import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { useNavigate, useNavigation } from 'react-router';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { Button } from '~/components/Button';
import { SelectField, TextField } from '~/components/Field';
import { useMediaQuery } from '~/components/hydration';
import { categoryNames, hardwareNames, sizeNames } from '~/messages/vocabulary';
import styles from './FilterForm.module.css';
import {
  type FilterName,
  type Filters,
  activeFilters,
  explorePath,
  filterNames,
  hardwareKinds,
  purposes,
  readFilters,
  setupSizes,
  toSearch,
} from './filters';
import { messages } from './messages';

/** Long enough to finish a word, short enough to feel like it follows along. */
const typingPause = 300;

/**
 * Keeps the form and the address in step. Without script the form simply
 * submits; with it, each change updates the address.
 */
function useLiveForm(filters: Filters, apps: number) {
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const current = toSearch(filters);
  /** The last address this form asked for. Anything else came from a chip, a link or "back". */
  const asked = useRef(current);

  const fill = (search: string, names: readonly FilterName[]) => {
    const values = readFilters(new URLSearchParams(search));
    for (const name of names) {
      const field = form.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
        field.value = values[name] ?? '';
      }
    }
  };

  // Fields are left uncontrolled, so words typed before the script arrives are not wiped.
  const seen = useRef({ current, apps });
  useEffect(() => {
    // Our own changes landing are left alone: the fields may already be ahead of them.
    const elsewhere = seen.current.current !== current && current !== asked.current;
    const listArrived = seen.current.apps !== apps;
    seen.current = { current, apps };
    if (elsewhere) {
      asked.current = current;
      clearTimeout(timer.current);
      fill(current, filterNames);
    } else if (listArrived) fill(current, ['app']);
  }, [current, apps]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // A chip, a link or "back" wins over words still waiting. The fields follow at once, not when
  // the page arrives, so that whatever is typed meanwhile stays.
  const { location: next } = useNavigation();
  const heading = next?.pathname === '/explore' ? next.search : next && null;
  useEffect(() => {
    if (heading === undefined) return;
    const going = toSearch(readFilters(new URLSearchParams(heading ?? '')));
    if (heading !== null && going === asked.current) return;
    clearTimeout(timer.current);
    if (heading === null) return;
    asked.current = going;
    fill(going, filterNames);
  }, [heading]);

  const apply = (replace: boolean) => {
    clearTimeout(timer.current);
    if (!form.current) return;
    const values = new URLSearchParams();
    for (const [name, value] of new FormData(form.current)) {
      if (typeof value === 'string') values.set(name, value);
    }
    const next = readFilters(values);
    if (toSearch(next) === asked.current) return;
    asked.current = toSearch(next);
    void navigate(explorePath(next), { replace, preventScrollReset: true });
  };

  return {
    ref: form,
    onSubmit: (event: SyntheticEvent) => {
      event.preventDefault();
      apply(false);
    },
    onChange: (event: SyntheticEvent) => {
      // Changes replace each other in the history: arrowing through a closed list
      // changes it at every step. Typed words also wait for a pause.
      if (event.target instanceof HTMLInputElement) {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => apply(true), typingPause);
      } else apply(true);
    },
  };
}

export function FilterForm({ filters, apps }: { filters: Filters; apps: CatalogueApp[] }) {
  const live = useLiveForm(filters, apps.length);
  const wide = useMediaQuery('(width >= 64rem)');
  const count = activeFilters(filters).filter((name) => name !== 'q').length;
  const [opened, setOpened] = useState(false);
  const text = messages;
  const unknownApp = filters.app && !apps.some((app) => app.slug === filters.app) ? filters.app : null;

  return (
    <form method="get" action="/explore" role="search" className={styles.form} {...live}>
      <div className={styles.search}>
        <TextField
          label={text.search}
          type="search"
          name="q"
          defaultValue={filters.q ?? ''}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="search"
          data-shortcut="search"
        />
        <Button type="submit" look="main" icon="explore">
          {text.submit}
        </Button>
      </div>
      <details
        className={styles.filters}
        open={wide || opened}
        onToggle={(event) => {
          if (!wide) setOpened(event.currentTarget.open);
        }}
      >
        <summary>{count ? text.filtersOn(count) : text.filters}</summary>
        <div className={styles.fields}>
          <SelectField label={text.app} name="app" defaultValue={filters.app ?? ''}>
            <option value="">{text.any}</option>
            {unknownApp && <option value={unknownApp}>{unknownApp}</option>}
            {apps.map((app) => (
              <option key={app.id} value={app.slug}>
                {app.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={text.hardware} name="hardware" defaultValue={filters.hardware ?? ''}>
            <option value="">{text.any}</option>
            {hardwareKinds.map((kind) => (
              <option key={kind} value={kind}>
                {hardwareNames[kind]}
              </option>
            ))}
          </SelectField>
          <SelectField label={text.size} name="size" defaultValue={filters.size ?? ''}>
            <option value="">{text.any}</option>
            {setupSizes.map((size) => (
              <option key={size} value={size}>
                {sizeNames[size]}
              </option>
            ))}
          </SelectField>
          <SelectField label={text.purpose} name="purpose" defaultValue={filters.purpose ?? ''}>
            <option value="">{text.any}</option>
            {purposes.map((purpose) => (
              <option key={purpose} value={purpose}>
                {categoryNames[purpose]}
              </option>
            ))}
          </SelectField>
        </div>
      </details>
    </form>
  );
}

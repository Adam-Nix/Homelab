import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useContext, useEffect, useRef, useState } from 'react';
import {
  Button as AriaButton,
  ComboBox,
  ComboBoxStateContext,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Text,
} from 'react-aria-components';
import { browserApi } from '~/api/browser-client';
import type { AppRef, CatalogueApp } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';
import { OfflineError } from '~/api/errors';
import { queries } from '~/api/queries';
import { Button } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { categoryNames } from '~/messages/vocabulary';
import './style-nonce';
import styles from './AppPicker.module.css';
import { TypeItIn } from './TypeItIn';
import { appRefOf } from './catalogue';
import { addInputFor } from './custom-app';
import { messages } from './messages';
import { useDebounced } from './use-debounced';
import { useOnline } from './use-online';

export interface AppPickerProps {
  /** Apps already in the rack, shown as such rather than hidden. */
  ownAppIds: string[];
  /**
   * Called with what to send and how to show it. For an app typed in by hand,
   * `app.id` is made up here and only stands in until the service gives a real one.
   */
  onPick: (input: AddItem, app: AppRef) => void;
  busy?: boolean;
}

/** What the server is asked for, and whether it can answer. */
function useSearch(query: string) {
  const online = useOnline();
  const q = useDebounced(query.trim(), 200);
  const search = useQuery({
    ...queries.apps(browserApi, { ...(q ? { q } : {}), limit: 60 }),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const offline = !online || search.error instanceof OfflineError;
  return {
    apps: search.data?.data.items ?? [],
    offline,
    failed: search.isError && !offline,
    // While the last answer still stands in for the new one, nothing can be said about it.
    pending: search.isPending || search.isPlaceholderData || q !== query.trim(),
  };
}

/**
 * The combo box opens its list as someone types, but only if there is something in it at that
 * moment. When the answer comes later, this opens it.
 */
function OpenWhenFound({ found }: { found: number }) {
  const state = useContext(ComboBoxStateContext);
  const before = useRef(found);
  useEffect(() => {
    const arrived = before.current === 0 && found > 0;
    before.current = found;
    if (arrived && state?.isFocused && state.inputValue.trim() !== '') state.open(null, 'input');
  }, [found, state]);
  return null;
}

/** Searches the catalogue, with a way to type in what is missing. Load it with `lazy()`. */
export default function AppPicker({ ownAppIds, onPick, busy }: AppPickerProps) {
  const [query, setQuery] = useState('');
  const [typing, setTyping] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { apps, offline, failed, pending } = useSearch(query);
  const returning = useRef(false);
  const hydrated = useHydrated();

  // Back to the search box once it is on the page again.
  useEffect(() => {
    if (typing || !returning.current) return;
    returning.current = false;
    input.current?.focus();
  }, [typing]);

  const pick = (app: CatalogueApp) => {
    setQuery('');
    onPick(addInputFor(appRefOf(app)), appRefOf(app));
  };

  if (typing) {
    return (
      <TypeItIn
        initialName={query}
        busy={busy}
        onPick={(add, app) => {
          setTyping(false);
          setQuery('');
          onPick(add, app);
        }}
        onCancel={() => {
          returning.current = true;
          setTyping(false);
        }}
      />
    );
  }

  const nothing = !pending && query.trim() !== '' && apps.length === 0;
  return (
    <div className={styles.picker}>
      <ComboBox
        className={styles.combo}
        items={apps}
        inputValue={query}
        onInputChange={setQuery}
        // Nothing stays selected: choosing hands the app over and the box is ready again.
        value={null}
        onChange={(key) => {
          const app = apps.find((one) => one.id === key);
          if (app) pick(app);
        }}
        disabledKeys={ownAppIds}
        allowsCustomValue
        // Until the page is awake, what is typed would be lost.
        isReadOnly={!hydrated}
        // An empty list closes, so that it never covers what is below; the line under the box says why.
      >
        <OpenWhenFound found={apps.length} />
        <Label>{messages.search}</Label>
        <Text slot="description" className={styles.hint}>
          {messages.searchHint}
        </Text>
        <div className={styles.box}>
          <Input ref={input} className={styles.input} autoCapitalize="none" enterKeyHint="search" />
          <AriaButton className={styles.toggle} aria-label={messages.open}>
            <Icon name="chevron" />
          </AriaButton>
        </div>
        <Popover className={styles.popover}>
          <ListBox<CatalogueApp> className={styles.list} aria-label={messages.results}>
            {(app) => <Result app={app} inRack={ownAppIds.includes(app.id)} />}
          </ListBox>
        </Popover>
      </ComboBox>
      <div role="status">
        {offline ? (
          <Hint tone="warning">{messages.offline}</Hint>
        ) : failed ? (
          <Hint tone="warning">{messages.failed}</Hint>
        ) : (
          nothing && <Hint>{messages.nothing(query.trim())}</Hint>
        )}
      </div>
      <Button icon="edit" onClick={() => setTyping(true)}>
        {messages.typeItIn}
      </Button>
    </div>
  );
}

function Result({ app, inRack }: { app: CatalogueApp; inRack: boolean }) {
  return (
    <ListBoxItem id={app.id} textValue={app.name} className={styles.result}>
      <span className={styles.tab} data-cable={app.cable} />
      <Icon name={app.category} />
      <span className={styles.words}>
        <Text slot="label" className={styles.name}>
          {app.name}
        </Text>
        <Text slot="description" className={styles.summary}>
          {categoryNames[app.category]}. {app.summary}
          {inRack && <strong className={styles.owned}> {messages.inRack}</strong>}
        </Text>
      </span>
    </ListBoxItem>
  );
}

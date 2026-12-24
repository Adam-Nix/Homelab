import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePreferences } from '~/app/PreferencesProvider';
import { Button } from '~/components/Button';
import { useHydrated, useMediaQuery } from '~/components/hydration';
import styles from './Notices.module.css';
import { messages } from './messages';
import { applyUpdate, useUpdateReady } from './registration';
import { hasUnsavedTyping } from './typing';

/** A bar that stays put would take too much of a small screen or of large text. */
function useInPage() {
  const cramped = useMediaQuery('(max-width: 19em), (height < 30em)');
  const narrow = useMediaQuery('(width < 48rem)');
  const { text } = usePreferences().preferences;
  return cramped || (narrow && (text === 'larger' || text === 'largest'));
}

/** Offers the new version. Nothing reloads until a button here is pressed. */
export function UpdateNotice() {
  const ready = useUpdateReady();
  const [later, setLater] = useState(false);
  const [warned, setWarned] = useState(false);
  const cameFrom = useRef<Element | null>(null);
  const inPage = useInPage();
  const hydrated = useHydrated();
  const text = messages.update;

  const reload = () => {
    if (hasUnsavedTyping() && !warned) setWarned(true);
    else void applyUpdate();
  };

  /** The bar is about to go, so focus returns to where it was before. */
  const putOff = () => {
    const from = cameFrom.current;
    const target = from?.isConnected ? from : document.querySelector('main');
    if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    setLater(true);
  };

  const region = (
    // The region is always there, so that filling it is announced.
    <div role="status" className={styles.region} data-print="hide">
      {ready && !later && (
        // Only listens to where focus came from. The buttons inside do the work.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          className={styles.update}
          data-update-bar={inPage ? 'page' : 'fixed'}
          onFocus={({ currentTarget, relatedTarget }) => {
            if (relatedTarget && !currentTarget.contains(relatedTarget)) cameFrom.current = relatedTarget;
          }}
        >
          <p>{warned ? text.unsaved : text.ready}</p>
          <Button look={warned ? 'danger' : 'main'} onClick={reload}>
            {warned ? text.reloadAnyway : text.reload}
          </Button>
          <Button onClick={putOff}>{text.later}</Button>
        </div>
      )}
    </div>
  );
  // Outside the main part, so that it is fixed to the screen in every browser.
  return hydrated && !inPage ? createPortal(region, document.body) : region;
}

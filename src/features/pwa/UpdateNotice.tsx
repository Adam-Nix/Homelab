import { useCallback, useRef, useState } from 'react';
import { Button } from '~/components/Button';
import styles from './Notices.module.css';
import { messages } from './notice-messages';
import { applyUpdate, useUpdateReady } from './registration';
import { hasUnsavedTyping } from './typing';

/**
 * A bar fixed to the screen must not take much of it. Its height is measured,
 * because a small screen, large text and zoom all change it.
 */
function useFitsAsBar() {
  const [tall, setTall] = useState(false);
  const bar = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    let width = window.innerWidth;
    const measure = () => {
      if (element.dataset.updateBar === 'fixed' && element.offsetHeight > window.innerHeight * 0.3) {
        setTall(true);
      }
    };
    // A different width may give it room again.
    const resized = () => {
      if (window.innerWidth === width) measure();
      else setTall(false);
      width = window.innerWidth;
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', resized);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resized);
    };
  }, []);
  return { bar, fits: !tall };
}

/** Offers the new version. Nothing reloads until a button here is pressed. */
export function UpdateNotice() {
  const ready = useUpdateReady();
  const [later, setLater] = useState(false);
  const [warned, setWarned] = useState(false);
  const cameFrom = useRef<Element | null>(null);
  const { bar, fits } = useFitsAsBar();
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

  return (
    // The region is always there, so that filling it is announced.
    <div role="status" className={styles.region} data-print="hide">
      {ready && !later && (
        // Only listens to where focus came from. The buttons inside do the work.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          className={styles.update}
          ref={bar}
          data-update-bar={fits ? 'fixed' : 'page'}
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
}

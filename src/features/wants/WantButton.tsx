import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import type { AppRef } from '~/api/contract/catalogue';
import { signInPath, useSession } from '~/app/session';
import { SignedOutHint } from '~/features/auth/SignedOutHint';
import { Button, ButtonLink } from '~/components/Button';
import { Icon } from '~/components/Icon';
import styles from './WantButton.module.css';
import { messages } from './messages';
import { useWant } from './use-want';

interface WantButtonProps {
  app: AppRef;
  wanted: boolean;
  /** Handle of the person whose rack this was seen in. */
  from?: string;
}

export function WantButton(props: WantButtonProps) {
  const { wanted } = props;
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(wanted);

  // The button and the link replace each other, and focus would go with the old one.
  useLayoutEffect(() => {
    if (shown.current === wanted) return;
    shown.current = wanted;
    if (document.activeElement !== document.body) return;
    box.current?.querySelector<HTMLElement>('a, button')?.focus();
  }, [wanted]);

  return (
    <div ref={box} className={styles.want}>
      <Control {...props} />
    </div>
  );
}

function Control({ app, wanted, from }: WantButtonProps) {
  const { person } = useSession();
  const { pathname, search } = useLocation();
  const { busy, save, error } = useWant(app, from);
  if (wanted) {
    return (
      <Link to="/want-to-try" className={styles.saved}>
        <Icon name="check" />
        {messages.onList}
      </Link>
    );
  }
  if (!person) {
    return (
      <ButtonLink look="main" icon="bookmark" to={signInPath(pathname + search)}>
        {messages.save}
      </ButtonLink>
    );
  }
  return (
    <>
      <Button look="main" icon="bookmark" busy={busy} onClick={save}>
        {messages.save}
      </Button>
      <SignedOutHint error={error} />
    </>
  );
}

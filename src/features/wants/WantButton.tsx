import { Link, useLocation } from 'react-router';
import type { AppRef } from '~/api/contract/catalogue';
import { signInPath, useSession } from '~/app/session';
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

export function WantButton({ app, wanted, from }: WantButtonProps) {
  const { person } = useSession();
  const { pathname, search } = useLocation();
  const { busy, save } = useWant(app, from);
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
    <Button look="main" icon="bookmark" busy={busy} onClick={save}>
      {messages.save}
    </Button>
  );
}

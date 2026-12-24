import { useQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import { queries } from '~/api/queries';
import { messages as appMessages } from '~/app/messages';
import { Button, ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { Bone, Skeleton } from '~/components/Skeleton';
import { Finishes } from './Finishes';
import styles from './invite.module.css';
import { messages } from './messages';

const text = messages.join;

/** A code that is unknown or misshapen, as opposed to a service that did not answer. */
const badCode = (error: unknown) => error instanceof ApiError && [400, 404, 422].includes(error.status);

export function JoinPage({ code }: { code: string }) {
  const invite = useQuery(queries.invitePreview(browserApi, code));

  if (invite.isPending) {
    return (
      <Skeleton label={text.loading}>
        <div className={styles.page}>
          <Bone size="title" />
          <Bone />
          <Bone length="half" />
        </div>
      </Skeleton>
    );
  }

  if (invite.isError) {
    const bad = badCode(invite.error);
    return (
      <State
        icon={bad ? 'mail' : 'warning'}
        level={1}
        title={bad ? text.invalidTitle : text.failedTitle}
        actions={
          <>
            <ButtonLink look="main" to="/sign-up">
              {text.without}
            </ButtonLink>
            {!bad && <Button onClick={() => void invite.refetch()}>{appMessages.tryAgain}</Button>}
          </>
        }
      >
        <p>{bad ? text.invalid : text.failed}</p>
        <p>{text.what}</p>
      </State>
    );
  }

  const { from, code: known } = invite.data.data;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title(from.displayName)}</h1>
        <p className={styles.big}>{text.what}</p>
      </header>
      <section className={styles.panel}>
        <p className={styles.big}>{text.get(from.displayName)}</p>
        <div className={styles.actions}>
          <ButtonLink look="main" to={`/sign-up?invite=${encodeURIComponent(known)}`}>
            {text.start}
          </ButtonLink>
          <ButtonLink to="/sign-in">{text.signIn}</ButtonLink>
        </div>
        <ButtonLink look="plain" to={`/@${from.handle}`}>
          {text.see(from.displayName)}
        </ButtonLink>
      </section>
      <Finishes />
    </div>
  );
}

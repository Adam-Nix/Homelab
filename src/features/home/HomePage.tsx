import { useSession } from '~/app/session';
import { appConfig } from '~/app.config';
import { ButtonLink } from '~/components/Button';
import { DraftSection } from './DraftSection';
import { ExampleRack } from './ExampleRack';
import { GaveUp } from './GaveUp';
import styles from './Home.module.css';
import { messages } from './messages';

export function HomePage() {
  const { person } = useSession();
  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <h1>{appConfig.tagline}</h1>
        {person ? (
          <div className={styles.signedIn}>
            <ButtonLink look="main" icon="rack" to="/my-homelab">
              {messages.yours.action}
            </ButtonLink>
            <p>{messages.yours.text}</p>
          </div>
        ) : (
          <p className={styles.intro} data-needs-script>
            {messages.intro}
          </p>
        )}
      </header>
      <DraftSection />
      <div className={styles.more}>
        <GaveUp />
        <ExampleRack />
        <section className={styles.never} aria-labelledby="never-title">
          <h2 id="never-title">{messages.never.title}</h2>
          <dl>
            {messages.never.items.map(({ what, more }) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>{more}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

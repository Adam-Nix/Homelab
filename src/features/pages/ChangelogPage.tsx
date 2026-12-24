import { Time } from '~/components/Time';
import { releases } from './changelog';
import styles from './TextPage.module.css';
import { messages } from './messages';

export function ChangelogPage() {
  return (
    <article className={styles.page}>
      <header className={styles.top}>
        <h1>{messages.changelog.title}</h1>
        <p className={styles.intro}>{messages.changelog.intro}</p>
      </header>
      <div className={styles.panel}>
        {releases.map((release) => (
          <section key={release.date}>
            <h2>
              <Time iso={`${release.date}T12:00:00Z`} />
            </h2>
            <div className={styles.body}>
              <h3>{release.title}</h3>
              <ul>
                {release.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}

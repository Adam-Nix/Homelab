import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '~/components/Icon';
import type { Block, Page } from './content';
import { messages } from './messages';
import styles from './TextPage.module.css';

function Part({ block }: { block: Block }) {
  if (typeof block === 'string') return <p>{block}</p>;
  if ('list' in block) {
    return (
      <ul>
        {block.list.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }
  return (
    <p>
      {'to' in block ? (
        <Link to={block.to} className={styles.link}>
          {block.link}
        </Link>
      ) : (
        <a href={block.href} rel="noopener noreferrer" className={styles.link}>
          {block.link}
        </a>
      )}
    </p>
  );
}

/** The layout of every page that is mostly reading: headings beside their text where there is room. */
export function TextPage({ page, children }: { page: Page; children?: ReactNode }) {
  return (
    <article className={styles.page}>
      <header className={styles.top}>
        <h1>{page.title}</h1>
        {page.draft && (
          <p className={styles.draft}>
            <Icon name="warning" />
            {messages.draft}
          </p>
        )}
        {page.intro && <p className={styles.intro}>{page.intro}</p>}
      </header>
      <div className={styles.panel}>
        {page.sections.map((section) => (
          <section key={section.title} id={section.id}>
            <h2>{section.title}</h2>
            <div className={styles.body}>
              {section.blocks.map((block, index) => (
                <Part key={index} block={block} />
              ))}
            </div>
          </section>
        ))}
        {children}
      </div>
    </article>
  );
}

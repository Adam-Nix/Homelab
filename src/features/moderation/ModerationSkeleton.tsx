import { messages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './ModerationPage.module.css';

export function ModerationSkeleton() {
  return (
    <Skeleton label={messages.loading}>
      <div className={styles.page}>
        <div className={styles.head}>
          <Bone size="title" length="half" />
        </div>
        <div className={styles.list}>
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className={styles.report}>
              <Bone length="half" />
              <Bone />
              <Bone />
              <Bone length="short" />
            </div>
          ))}
        </div>
      </div>
    </Skeleton>
  );
}

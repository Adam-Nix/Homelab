import { messages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './WantsPage.module.css';

export function WantsSkeleton() {
  return (
    <Skeleton label={messages.loading}>
      <div className={styles.page}>
        <div className={styles.head}>
          <Bone size="title" length="half" />
          <Bone length="half" />
        </div>
        <div className={styles.list}>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className={styles.row}>
              <span className={styles.plate} />
              <div className={styles.what}>
                <Bone length="short" />
                <Bone length="half" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Skeleton>
  );
}

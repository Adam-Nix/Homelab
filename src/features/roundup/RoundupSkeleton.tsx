import { messages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './RoundupPage.module.css';

export function RoundupSkeleton() {
  return (
    <Skeleton label={messages.loading}>
      <div className={styles.page}>
        <div className={styles.head}>
          <Bone size="title" length="half" />
          <Bone length="half" />
        </div>
        <div className={styles.columns}>
          <div className={styles.column}>
            <Bone size="unit" />
            <Bone />
            <Bone />
            <Bone length="half" />
          </div>
          <div className={styles.column}>
            <Bone length="short" />
            <Bone />
            <Bone length="half" />
          </div>
        </div>
      </div>
    </Skeleton>
  );
}

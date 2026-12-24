import { messages as appMessages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './ComparePage.module.css';

export function CompareSkeleton() {
  return (
    <Skeleton label={appMessages.loading}>
      <div className={styles.page}>
        <Bone size="title" length="half" />
        <div className={styles.racks}>
          {[0, 1].map((side) => (
            <div key={side}>
              <Bone size="unit" />
              <Bone size="unit" />
              <Bone size="unit" />
            </div>
          ))}
        </div>
      </div>
    </Skeleton>
  );
}

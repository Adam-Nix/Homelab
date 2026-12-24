import { messages as appMessages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './AppPageView.module.css';

export function AppSkeleton() {
  return (
    <Skeleton label={appMessages.loading}>
      <div className={styles.page}>
        <div>
          <Bone size="title" length="half" />
          <Bone />
          <Bone length="half" />
        </div>
        <div>
          <Bone size="unit" />
          <Bone size="unit" />
          <Bone size="unit" />
        </div>
      </div>
    </Skeleton>
  );
}

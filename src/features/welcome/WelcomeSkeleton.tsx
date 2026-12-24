import { messages as appMessages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './welcome.module.css';

export function WelcomeSkeleton() {
  return (
    <Skeleton label={appMessages.loading}>
      <div className={styles.page}>
        <Bone size="title" length="half" />
        <div className={styles.panel}>
          <Bone length="half" />
          <Bone size="unit" />
          <Bone size="unit" />
          <Bone size="unit" />
        </div>
      </div>
    </Skeleton>
  );
}

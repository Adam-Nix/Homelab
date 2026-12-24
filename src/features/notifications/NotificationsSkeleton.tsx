import { messages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import styles from './NotificationsPage.module.css';

export function NotificationsSkeleton() {
  return (
    <Skeleton label={messages.loading}>
      <div className={styles.page}>
        <div className={styles.head}>
          <Bone size="title" length="half" />
          <Bone length="short" />
        </div>
        <div className={styles.list}>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className={styles.entry}>
              <span className={styles.plate} />
              <div className={styles.words}>
                <Bone length="half" />
                <Bone length="short" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Skeleton>
  );
}

import { messages as appMessages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import rack from '~/features/rack/Rack.module.css';
import styles from './EditorPage.module.css';

/** The editor's own layout with nothing in it yet. */
export function EditorSkeleton() {
  return (
    <Skeleton label={appMessages.loading}>
      <div className={styles.page}>
        <div className={styles.head}>
          <Bone size="title" length="half" />
        </div>
        <div className={styles.rack}>
          <div className={rack.rack}>
            {Array.from({ length: 8 }, (_, index) => (
              <Bone key={index} size="unit" />
            ))}
          </div>
        </div>
        <div className={styles.settings}>
          <Bone />
          <Bone length="half" />
        </div>
      </div>
    </Skeleton>
  );
}

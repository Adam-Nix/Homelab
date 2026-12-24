import { messages as appMessages } from '~/app/messages';
import { Bone, Skeleton } from '~/components/Skeleton';
import page from './ExplorePage.module.css';
import row from './RackRow.module.css';
import results from './Results.module.css';

export function RowSkeletons() {
  return (
    <Skeleton label={appMessages.loading}>
      <div className={results.rows}>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={row.row}>
            <Bone length="short" />
            <Bone size="unit" />
            <Bone size="unit" />
          </div>
        ))}
      </div>
    </Skeleton>
  );
}

export function ExploreSkeleton() {
  return (
    <div className={page.page}>
      <div className={page.head}>
        <Bone size="title" length="half" />
      </div>
      <div className={page.side}>
        <Bone size="unit" />
      </div>
      <div className={page.main}>
        <RowSkeletons />
      </div>
    </div>
  );
}

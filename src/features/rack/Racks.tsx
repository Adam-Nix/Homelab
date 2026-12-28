import { Suspense } from 'react';
import { lazyPart } from '~/components/lazy-part';
import { Rack, type RackProps } from './Rack';

// Most people have one machine, so this is fetched only for the others. Without it, it is one rack.
const ByMachine = lazyPart(() => import('./ByMachine'), Rack);

/** Someone's apps as one rack, or as one for each machine once they have said what runs where. */
export function Racks(props: RackProps) {
  const { hardware, items } = props;
  const split = hardware.length > 1 && items.some((item) => hardware.some((one) => one.id === item.hostId));
  if (!split) return <Rack {...props} />;
  return (
    <Suspense fallback={<Rack {...props} />}>
      <ByMachine {...props} />
    </Suspense>
  );
}

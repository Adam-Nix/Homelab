import { Suspense, lazy, useId, useState } from 'react';
import type { MyRack } from '~/api/contract/racks';
import { useSite } from '~/app/site';
import { Button, ButtonLink } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { useHydrated } from '~/components/hydration';
import { InstallOffer } from '../pwa/InstallOffer';
import { Rack } from '../rack/Rack';
import { UnitDetails } from '../rack/UnitDetails';
import { messages as rackMessages } from '../rack/messages';
import { itemKey } from '../rack/rack-item';
import { messages } from './messages';
import styles from './welcome.module.css';

const ShareDialog = lazy(() => import('../rack/ShareDialog'));
const text = messages.done;

/** The finished rack: something worth showing someone. */
export function DoneStep({ rack }: { rack: MyRack }) {
  const site = useSite();
  const hydrated = useHydrated();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const detailsId = useId();
  const open = rack.items.find((item) => itemKey(item) === openKey);

  return (
    <>
      <p>{rack.items.length > 0 ? text.lead : text.empty}</p>
      <fieldset className={styles.rack} disabled={!hydrated}>
        <Rack
          label={rackMessages.rackLabel(rack.owner.displayName, rack.items.length)}
          items={rack.items}
          hardware={rack.hardware}
          finish={rack.finish}
          openKey={openKey}
          detailsId={detailsId}
          onToggle={setOpenKey}
          now={Date.parse(site.renderedAt)}
        />
      </fieldset>
      {open && (
        <Dialog shape="sheet" title={open.app.name} onClose={() => setOpenKey(null)}>
          <div id={detailsId}>
            <UnitDetails item={open} rack={rack} />
          </div>
        </Dialog>
      )}
      <div className={styles.actions}>
        <ButtonLink look="main" to={`/@${rack.owner.handle}`}>
          {text.go}
        </ButtonLink>
        <Button icon="share" disabled={!hydrated} onClick={() => setSharing(true)}>
          {text.share}
        </Button>
      </div>
      {rack.items.length > 0 && <InstallOffer />}
      {sharing && (
        <Suspense>
          <ShareDialog rack={rack} onClose={() => setSharing(false)} />
        </Suspense>
      )}
    </>
  );
}

import { useId, useState } from 'react';
import { useSite } from '~/app/site';
import { Beside } from '~/components/Beside';
import { ButtonLink } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { useMediaQuery } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { Racks } from '~/features/rack/Racks';
import { ChangeList, Panel, StoppedList } from '~/features/rack/RackLists';
import page from '~/features/rack/RackPage.module.css';
import { Drawer, UnitDetails } from '~/features/rack/UnitDetails';
import { itemKey } from '~/features/rack/rack-item';
import { messages as rackMessages } from '~/features/rack/messages';
import { ChooseVersion } from '~/features/privacy-check/ChooseVersion';
import { useUnsentVisibility } from '~/features/privacy-check/use-unsent-visibility';
import type { MyRackState } from '~/offline/rack-edit';
import { messages } from './messages';

const text = messages.asOthers;

/** Your rack as a visitor would read it, with nothing to change. */
export function PreviewPage({ state }: { state: MyRackState }) {
  const { rack } = state;
  const { owner, items, visibility } = rack;
  const unsent = useUnsentVisibility();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const phone = useMediaQuery('(width < 48rem)');
  const detailsId = useId();
  const now = Date.parse(useSite().renderedAt);
  const open = items.find((item) => itemKey(item) === openKey) ?? null;
  const details = open && <UnitDetails item={open} rack={rack} />;

  return (
    <div className={page.page} data-open={open && !phone ? true : undefined}>
      <header className={page.who}>
        <h1>{messages.previewTitle}</h1>
        {/* Nothing is claimed while a change is on its way. */}
        {unsent?.conflict && <ChooseVersion />}
        {(!unsent || (unsent.told && !unsent.conflict)) && (
          <Hint tone={visibility === 'public' && !unsent ? 'quiet' : 'warning'}>
            {unsent ? text.unsent : text[visibility]}
          </Hint>
        )}
        <hgroup className={page.name}>
          <h2>{owner.displayName}</h2>
          <p className={page.handle}>@{owner.handle}</p>
        </hgroup>
        {owner.bio && <p className={page.bio}>{owner.bio}</p>}
        <div>
          <ButtonLink look="main" to="/my-homelab" icon="back">
            {text.back}
          </ButtonLink>
        </div>
      </header>
      <div className={page.rack}>
        <Racks
          label={text.rackLabel}
          items={items}
          hardware={rack.hardware}
          finish={rack.finish}
          openKey={openKey}
          detailsId={detailsId}
          onToggle={(key) => setOpenKey(key === openKey ? null : key)}
          now={now}
        />
        {items.length === 0 && <p>{text.empty}</p>}
      </div>
      {open && !phone && (
        <Beside className={page.details}>
          <Drawer id={detailsId} title={open.app.name} onClose={() => setOpenKey(null)}>
            {details}
          </Drawer>
        </Beside>
      )}
      {open && phone && (
        <Dialog shape="sheet" title={open.app.name} onClose={() => setOpenKey(null)}>
          {details}
        </Dialog>
      )}
      <div className={page.context}>
        <Panel id="stopped" title={rackMessages.stopped.title}>
          <StoppedList stopped={rack.stopped} name={owner.displayName} />
        </Panel>
        <Panel id="changes" title={rackMessages.changes.title}>
          <ChangeList changes={rack.changes} />
        </Panel>
      </div>
    </div>
  );
}

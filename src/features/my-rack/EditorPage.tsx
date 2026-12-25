import { useId, useRef } from 'react';
import { useSite } from '~/app/site';
import { Beside } from '~/components/Beside';
import { Dialog } from '~/components/Dialog';
import { InstallOffer } from '~/features/pwa/InstallOffer';
import { HiddenNotice } from '~/features/rack/HiddenNotice';
import { Drawer } from '~/features/rack/UnitDetails';
import { messages as rackMessages } from '~/features/rack/messages';
import { appKey } from '~/offline/identity';
import type { MyRackState } from '~/offline/rack-edit';
import { EditorHeader } from './EditorHeader';
import styles from './EditorPage.module.css';
import { EmptyRack } from './EmptyRack';
import { FinishPanel } from './FinishPanel';
import { HardwarePanel } from './HardwarePanel';
import { RackEditor } from './RackEditor';
import { Removed } from './Removed';
import { StoppedPanel } from './StoppedPanel';
import { SyncStatus } from './SyncStatus';
import { UnitEditor } from './UnitEditor';
import { VisibilityPanel } from './VisibilityPanel';
import { messages } from './messages';
import { useDrafts } from './use-drafts';
import { useDrawer } from './use-drawer';
import { useEdit } from './use-edit';
import { useRemoval } from './use-removal';

/** Past this many apps, links to what comes after the rack save a long scroll. */
const longRack = 12;

/** Installing the app is only worth suggesting once there is a rack to come back to. */
const worthInstalling = 3;

/** Your rack and everything you can change about it. */
export function EditorPage({ state }: { state: MyRackState }) {
  const { rack } = state;
  const { items, owner } = rack;
  const page = useRef<HTMLDivElement>(null);
  const detailsId = useId();
  const drawer = useDrawer(page, detailsId);
  const removal = useRemoval(state, page);
  const { run } = useEdit(state);
  const drafts = useDrafts(owner.handle);
  const now = Date.parse(useSite().renderedAt);
  const openIndex = items.findIndex((item) => appKey(item.app) === drawer.openKey);
  const open = items[openIndex] ?? null;
  const openKey = open && appKey(open.app);
  const { question } = removal;

  const details = open && openKey && (
    <UnitEditor
      key={openKey}
      item={open}
      state={state}
      visibility={rack.visibility}
      draft={drafts.of(openKey)}
      onDraft={(note) => drafts.type(openKey, note)}
      onSaved={(sent) => drafts.saved(openKey, sent)}
      onRemove={() => {
        drawer.close();
        removal.remove(open, openIndex);
      }}
    />
  );

  return (
    <div className={styles.page} data-open={open && !drawer.phone ? true : undefined} ref={page}>
      <EditorHeader rack={rack} />
      <div className={styles.rack}>
        <HiddenNotice hidden={rack.hidden} />
        {items.length > longRack && (
          <p className={styles.jump}>
            <a href="#stopped">{messages.jump.stopped}</a>
            <a href="#settings">{messages.jump.settings}</a>
          </p>
        )}
        <RackEditor
          status={<SyncStatus state={state} />}
          label={rackMessages.rackLabel(owner.displayName, items.length)}
          items={items}
          hardware={rack.hardware}
          finish={rack.finish}
          openKey={openKey}
          detailsId={detailsId}
          now={now}
          onToggle={drawer.toggle}
          onReorder={(itemIds) => void run({ kind: 'reorder', itemIds }, messages.failed.move)}
          gap={
            question && {
              index: question.index,
              content: (
                <Removed
                  key={appKey(question.item.app)}
                  name={question.item.app.name}
                  stopped={question.stopped}
                  state={state}
                  onUndo={() => question.stopped && removal.undo(question.stopped.id)}
                  onDone={removal.close}
                />
              ),
            }
          }
        />
        {items.length === 0 && <EmptyRack state={state} />}
        {items.length >= worthInstalling && <InstallOffer />}
      </div>
      {open && !drawer.phone && (
        <Beside className={styles.details}>
          <Drawer key={openKey} id={detailsId} title={open.app.name} onClose={drawer.close}>
            {details}
          </Drawer>
        </Beside>
      )}
      {open && drawer.phone && (
        <Dialog shape="sheet" title={open.app.name} onClose={drawer.close}>
          <div id={detailsId}>{details}</div>
        </Dialog>
      )}
      <div className={styles.settings} id="settings">
        <VisibilityPanel state={state} />
        <HardwarePanel state={state} />
        <FinishPanel state={state} />
        <StoppedPanel state={state} />
      </div>
    </div>
  );
}

import { useId, useRef, useState } from 'react';
import { useSite } from '~/app/site';
import { Dialog } from '~/components/Dialog';
import { Drawer } from '~/features/rack/UnitDetails';
import { messages as rackMessages } from '~/features/rack/messages';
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
import { useDrawer } from './use-drawer';
import { useEdit } from './use-edit';
import { useRemoval } from './use-removal';

/** Past this many apps, links to what comes after the rack save a long scroll. */
const longRack = 12;

/** Your rack and everything you can change about it. */
export function EditorPage({ state }: { state: MyRackState }) {
  const { rack } = state;
  const { items, owner } = rack;
  const page = useRef<HTMLDivElement>(null);
  const detailsId = useId();
  const drawer = useDrawer(page, detailsId);
  const removal = useRemoval(state, page);
  const { run } = useEdit(state);
  const [drafts, setDrafts] = useState<Partial<Record<string, string>>>({});
  const now = Date.parse(useSite().renderedAt);
  const open = items.find((item) => item.id === drawer.openId) ?? null;
  const { question } = removal;

  const details = open && (
    <UnitEditor
      key={open.id}
      item={open}
      state={state}
      visibility={rack.visibility}
      draft={drafts[open.id]}
      onDraft={(note) => setDrafts((all) => ({ ...all, [open.id]: note }))}
    />
  );

  return (
    <div className={styles.page} data-open={open && !drawer.phone ? true : undefined} ref={page}>
      <EditorHeader rack={rack} />
      <div className={styles.rack}>
        <SyncStatus state={state} />
        {items.length > longRack && (
          <p className={styles.jump}>
            <a href="#stopped">{messages.jump.stopped}</a>
            <a href="#settings">{messages.jump.settings}</a>
          </p>
        )}
        <RackEditor
          label={rackMessages.rackLabel(owner.displayName, items.length)}
          items={items}
          hardware={rack.hardware}
          finish={rack.finish}
          openId={open?.id ?? null}
          detailsId={detailsId}
          now={now}
          onToggle={drawer.toggle}
          onReorder={(itemIds) => void run({ kind: 'reorder', itemIds }, messages.failed.move)}
          onRemove={(item, index) => {
            drawer.close();
            removal.remove(item, index);
          }}
          gap={
            question && {
              index: question.index,
              content: (
                <Removed
                  key={question.item.id}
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
      </div>
      {open && !drawer.phone && (
        <div className={styles.details}>
          <Drawer key={open.id} id={detailsId} title={open.app.name} onClose={drawer.close}>
            {details}
          </Drawer>
        </div>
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

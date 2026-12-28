import { useId, useRef, useState } from 'react';
import { useSite } from '~/app/site';
import { Beside } from '~/components/Beside';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { InstallOffer } from '~/features/pwa/InstallOffer';
import { HiddenNotice } from '~/features/rack/HiddenNotice';
import { Machine } from '~/features/rack/ByMachine';
import { type MachineGroup, byMachine } from '~/features/rack/by-machine';
import { Drawer } from '~/features/rack/UnitDetails';
import { messages as rackMessages } from '~/features/rack/messages';
import { appKey } from '~/offline/identity';
import type { MyRackState } from '~/offline/rack-edit';
import { machineOf } from '~/rules/machines';
import { EditorHeader } from './EditorHeader';
import styles from './EditorPage.module.css';
import { EmptyRack } from './EmptyRack';
import { FinishPanel } from './FinishPanel';
import { HardwarePanel, mostMachines } from './HardwarePanel';
import { RackEditor } from './RackEditor';
import { Removed } from './Removed';
import { StoppedPanel } from './StoppedPanel';
import { SyncStatus } from './SyncStatus';
import { UnitEditor } from './UnitEditor';
import { VisibilityPanel } from './VisibilityPanel';
import { messages } from './messages';
import { reorderPart } from './move';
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
  const { items, owner, hardware } = rack;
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
  /** The part of the machines panel that is open. */
  const [machine, setMachine] = useState<string | null>(null);
  const groups = byMachine(hardware, items);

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

  const editor = { finish: rack.finish, openKey, detailsId, now, onToggle: drawer.toggle };
  const reorder = (itemIds: string[]) => void run({ kind: 'reorder', itemIds }, messages.failed.move);
  const removed = question && {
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
  };
  /** The question about a removed app stands in the rack it came out of, or in the last one. */
  const gapIn = (group: MachineGroup) => {
    if (!removed) return null;
    const home = machineOf(hardware, question.item) ?? 'nowhere';
    const there = groups?.some((one) => one.id === home) ? home : groups?.at(-1)?.id;
    if (group.id !== there) return null;
    const above = new Set(items.slice(0, removed.index));
    return { index: group.items.filter((item) => above.has(item)).length, content: removed.content };
  };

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
        {groups ? (
          <>
            <SyncStatus state={state} />
            {groups.map((group) => (
              <Machine key={group.id} group={group}>
                <RackEditor
                  {...editor}
                  label={`${group.label}, ${messages.count(group.items.length)}`}
                  machine={group.label}
                  items={group.items}
                  hardware={group.hardware}
                  onReorder={(ids) =>
                    reorder(
                      reorderPart(
                        items.map((item) => item.id),
                        ids,
                      ),
                    )
                  }
                  gap={gapIn(group)}
                />
              </Machine>
            ))}
          </>
        ) : (
          <RackEditor
            {...editor}
            status={<SyncStatus state={state} />}
            label={rackMessages.rackLabel(owner.displayName, items.length)}
            items={items}
            hardware={hardware}
            onReorder={reorder}
            gap={removed && { index: removed.index, content: removed.content }}
          />
        )}
        {items.length > 0 && hardware.length < mostMachines && machine !== 'new' && (
          <div>
            <Button look="plain" icon="add" onClick={() => setMachine('new')} data-needs-script>
              {hardware.length === 0 ? messages.machine.first : messages.machine.another}
            </Button>
          </div>
        )}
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
        <HardwarePanel state={state} open={machine} onOpen={setMachine} />
        <FinishPanel state={state} />
        <StoppedPanel state={state} />
      </div>
    </div>
  );
}

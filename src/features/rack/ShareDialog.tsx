import { useState } from 'react';
import type { MyRack, Rack } from '~/api/contract/racks';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { TextField } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import styles from './ShareDialog.module.css';
import HiddenWords from './HiddenWords';
import { messages } from './dialog-messages';
import { messages as rackMessages } from './messages';
import { ChooseVersion } from '../privacy-check/ChooseVersion';
import { useUnsentVisibility } from '../privacy-check/use-unsent-visibility';

const text = messages.shareDialog;

export function CopyField({ label, value, action }: { label: string; value: string; action: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <div className={styles.copy}>
      <TextField
        label={label}
        value={value}
        readOnly
        onFocus={(event) => event.target.select()}
        error={state === 'failed' ? text.copyFailed : null}
      />
      <Button
        icon={state === 'copied' ? 'check' : 'link'}
        onClick={() => {
          // On a plain http address there is no clipboard at all, which counts as a refusal.
          Promise.resolve()
            .then(() => navigator.clipboard.writeText(value))
            .then(
              () => setState('copied'),
              () => setState('failed'),
            );
        }}
      >
        {action}
      </Button>
      <span role="status">{state === 'copied' && text.copied}</span>
    </div>
  );
}

/** A name can hold what Markdown reads as a link, and this goes into somebody else's page. */
const plainMarkdown = (words: string) => words.replace(/[\\[\]()<>!`*_]/g, '\\$&');

/** `linkKey` is only known to the owner, and only matters for a link-only rack. */
export default function ShareDialog({
  rack,
  onClose,
}: {
  rack: Rack & Partial<MyRack>;
  onClose: () => void;
}) {
  const { origin } = useSite();
  const canUseSystem = useHydrated() && 'share' in navigator;
  const { owner, visibility, linkKey } = rack;
  // Only ever about your own rack.
  const waiting = useUnsentVisibility();
  const unsent = rack.viewer.isOwner ? waiting : null;
  const base = `${origin}/@${owner.handle}`;
  const url = visibility === 'link' && linkKey ? `${base}?key=${linkKey}` : base;
  const badge = `[![${plainMarkdown(rackMessages.title(owner.displayName, owner.handle))}](${origin}/badge/${owner.handle}.svg)](${base})`;
  const isPublic = visibility === 'public';

  // Every link, picture and badge of a hidden rack would fail for whoever it was sent to.
  if (rack.hidden) {
    return (
      <Dialog title={text.title} onClose={onClose}>
        <HiddenWords />
      </Dialog>
    );
  }

  // Who the link, picture and badge would work for is not yet what the screen says.
  if (unsent) {
    return (
      <Dialog title={text.title} onClose={onClose}>
        {unsent.conflict ? (
          <ChooseVersion onFollow={onClose} />
        ) : (
          unsent.told && <Hint tone="warning">{text.unsent}</Hint>
        )}
      </Dialog>
    );
  }

  return (
    <Dialog title={text.title} onClose={onClose}>
      {visibility === 'private' && <Hint tone="warning">{text.privateNote}</Hint>}
      {visibility === 'link' && <Hint tone="warning">{text.linkNote}</Hint>}
      {isPublic && (
        <img
          className={styles.picture}
          src={`/og/${owner.handle}.png`}
          alt={text.imageAlt(owner.displayName)}
          width={1200}
          height={630}
        />
      )}
      <CopyField label={text.link} value={url} action={text.copy} />
      <div className={styles.actions}>
        {canUseSystem && (
          <Button
            icon="share"
            onClick={() => {
              // Closing the system sheet rejects the promise. That is a choice, not a fault.
              navigator
                .share({ url, title: rackMessages.title(owner.displayName, owner.handle) })
                .catch(() => undefined);
            }}
          >
            {text.system}
          </Button>
        )}
        {isPublic && (
          <a
            className={styles.download}
            href={`/og/${owner.handle}.png`}
            download={`${owner.handle}-homelab.png`}
          >
            {text.image}
          </a>
        )}
      </div>
      {isPublic && (
        <>
          <CopyField label={text.badge} value={badge} action={text.copyBadge} />
          <Hint>{text.badgeHelp}</Hint>
        </>
      )}
    </Dialog>
  );
}

import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import type { Rack } from '~/api/contract/racks';
import { signInPath, useSession } from '~/app/session';
import { SignedOutHint } from '~/features/auth/SignedOutHint';
import { Button, ButtonLink } from '~/components/Button';
import styles from './RackActions.module.css';
import { messages } from './messages';
import { type PersonAction, usePersonActions } from './use-person-actions';

// Fetched on first use, to keep what a visitor downloads small.
const ReportDialog = lazy(() => import('./ReportDialog'));
const ShareDialog = lazy(() => import('./ShareDialog'));

interface RackActionsProps {
  rack: Rack;
  linkKey: string | undefined;
}

export function RackActions({ rack, linkKey }: RackActionsProps) {
  const { owner, viewer, visibility } = rack;
  const [sharing, setSharing] = useState(false);
  // Following and comparing need the rack to stay visible without its private link.
  const canFollow = !viewer.isOwner && !viewer.isBlocked && visibility === 'public';

  return (
    <div className={styles.actions} data-print="hide">
      {viewer.isOwner && (
        <ButtonLink look="main" to="/my-rack" icon="edit">
          {messages.edit}
        </ButtonLink>
      )}
      {canFollow && <Follow rack={rack} />}
      {canFollow && <Compare handle={owner.handle} />}
      <Button icon="share" onClick={() => setSharing(true)} data-needs-script>
        {messages.share}
      </Button>
      {!viewer.isOwner && <More rack={rack} linkKey={linkKey} />}
      <Suspense>
        {sharing && <ShareDialog rack={{ ...rack, linkKey }} onClose={() => setSharing(false)} />}
      </Suspense>
    </div>
  );
}

function Follow({ rack: { owner, viewer } }: { rack: Rack }) {
  const { person } = useSession();
  const { pathname } = useLocation();
  const { pending, run, error } = usePersonActions(owner);
  if (!person) {
    return (
      <ButtonLink look="main" to={signInPath(pathname, 'follow')} icon="add">
        {messages.follow}
      </ButtonLink>
    );
  }
  const { isFollowing } = viewer;
  return (
    <>
      <Button
        look={isFollowing ? 'outline' : 'main'}
        icon={isFollowing ? 'check' : 'add'}
        busy={pending === 'follow' || pending === 'unfollow'}
        title={isFollowing ? messages.unfollow : undefined}
        onClick={() => run(isFollowing ? 'unfollow' : 'follow')}
      >
        {isFollowing ? messages.following : messages.follow}
      </Button>
      <SignedOutHint error={error} />
    </>
  );
}

/** Marks the way back from signing in as one that was meant for the comparison. */
const toCompare = 'compare';

function Compare({ handle }: { handle: string }) {
  const { person } = useSession();
  const { pathname } = useLocation();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const comparison = person && `/compare/${person.handle}/${handle}`;
  const asked = search.has(toCompare);

  // Signing in comes back here, and only now is it known whose rack to compare with.
  useEffect(() => {
    if (asked && comparison && person.handle !== handle) void navigate(comparison, { replace: true });
  }, [asked, comparison, person?.handle, handle, navigate]);

  return (
    <ButtonLink to={comparison ?? signInPath(`${pathname}?${toCompare}`, 'compare')} icon="compare">
      {messages.compare}
    </ButtonLink>
  );
}

function More({ rack: { owner, viewer }, linkKey }: RackActionsProps) {
  const { run, error } = usePersonActions(owner, viewer.isFollowing);
  const [reporting, setReporting] = useState(false);
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const text = messages.more;

  /** Closing the menu first gives focus back to the button that opened it. */
  const choose = (act: () => void) => () => {
    menu.current?.hidePopover();
    act();
  };
  const action = (name: PersonAction) => choose(() => run(name));

  return (
    <div className={styles.more} data-needs-script>
      <Button icon="more" iconOnly popoverTarget={menuId}>
        {text.label}
      </Button>
      <div id={menuId} popover="auto" className={styles.menu} ref={menu}>
        <Button look="plain" onClick={action(viewer.isMuted ? 'unmute' : 'mute')}>
          {viewer.isMuted ? text.muted : text.mute}
        </Button>
        <Button look="plain" onClick={action(viewer.isBlocked ? 'unblock' : 'block')}>
          {viewer.isBlocked ? text.unblock : text.block}
        </Button>
        <Button look="plain" icon="flag" onClick={choose(() => setReporting(true))}>
          {text.report}
        </Button>
      </div>
      <SignedOutHint error={error} />
      <Suspense>
        {reporting && <ReportDialog owner={owner} linkKey={linkKey} onClose={() => setReporting(false)} />}
      </Suspense>
    </div>
  );
}

import { useId, useState } from 'react';
import { Link } from 'react-router';
import type { Report, ReportDecision } from '~/api/contract/account';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { Time } from '~/components/Time';
import { messages as rackMessages } from '~/features/rack/dialog-messages';
import styles from './ModerationPage.module.css';
import { ReportedText } from './ReportedText';
import { messages } from './messages';

export type Action = ReportDecision['action'];

interface ReportCardProps {
  report: Report;
  /** The decision under way for this report, if any. */
  pending: Action | null;
  onDecide: (action: Action) => void;
}

export function ReportCard({ report, pending, onDecide }: ReportCardProps) {
  const { about, appName, text, reason, detail, reportedAt } = report;
  const [confirming, setConfirming] = useState(false);
  const id = useId();

  const choice = (action: Action, label: string, will: string, onClick: () => void) => (
    <li>
      <Button
        look={action === 'hide-rack' ? 'danger' : 'outline'}
        busy={pending === action}
        // One decision closes the report, so the others wait for it.
        aria-disabled={pending !== null || undefined}
        aria-describedby={`${id}-${action}`}
        onClick={() => {
          if (pending === null) onClick();
        }}
      >
        {label}
      </Button>
      <p id={`${id}-${action}`}>{will}</p>
    </li>
  );

  return (
    <li className={styles.report}>
      <header className={styles.about}>
        <h2 tabIndex={-1}>{messages.about(about.displayName)}</h2>
        <p>{appName === null ? messages.whole : messages.app(appName)}</p>
        <p>
          <Link to={`/@${about.handle}`}>{messages.openRack(about.displayName)}</Link>
        </p>
      </header>
      <dl className={styles.facts}>
        <dt>{messages.reason}</dt>
        <dd>{rackMessages.reportDialog.reasons[reason]}</dd>
        <dt>{messages.detail}</dt>
        <dd>{detail || messages.noDetail}</dd>
        <dt>{messages.reported}</dt>
        <dd>
          <Time iso={reportedAt} format="full" />
        </dd>
      </dl>
      <ReportedText report={report} />
      <ul role="list" className={styles.choices}>
        {choice('dismiss', messages.dismiss, messages.dismissWill, () => onDecide('dismiss'))}
        {Boolean(text) &&
          choice(
            'clear-note',
            messages.clear,
            appName === null ? messages.clearBioWill : messages.clearNoteWill,
            () => onDecide('clear-note'),
          )}
        {choice('hide-rack', messages.hide, messages.hideWill, () => setConfirming(true))}
      </ul>
      {confirming && (
        <Dialog title={messages.confirmTitle(about.displayName)} onClose={() => setConfirming(false)}>
          <p>{messages.confirmBody(about.displayName)}</p>
          <div className={styles.confirm}>
            <Button onClick={() => setConfirming(false)}>{messages.cancel}</Button>
            <Button
              look="danger"
              onClick={() => {
                setConfirming(false);
                onDecide('hide-rack');
              }}
            >
              {messages.confirm}
            </Button>
          </div>
        </Dialog>
      )}
    </li>
  );
}

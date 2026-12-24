import { useState } from 'react';
import { ReportReason } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { Choice, TextArea } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { useToasts } from '~/components/Toasts';
import { messages } from './messages';
import { isTooMany, useReport } from './use-person-actions';

const text = messages.reportDialog;
const reasons = ReportReason.options.map((value) => ({ value, label: text.reasons[value] }));

interface ReportDialogProps {
  owner: PersonRef;
  linkKey?: string;
  onClose: () => void;
}

export default function ReportDialog({ owner, linkKey, onClose }: ReportDialogProps) {
  const { say } = useToasts();
  const [reason, setReason] = useState<ReportReason>('private-information');
  const [detail, setDetail] = useState('');
  const report = useReport(() => {
    say(text.done);
    onClose();
  });

  return (
    <Dialog title={text.title(owner.displayName)} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          report.mutate({ handle: owner.handle, key: linkKey, reason, detail });
        }}
      >
        <Choice legend={text.reason} name="reason" value={reason} options={reasons} onChange={setReason} />
        <TextArea
          label={text.detail}
          maxLength={280}
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
        />
        {report.error && <Hint tone="error">{isTooMany(report.error) ? text.tooMany : text.failed}</Hint>}
        <Button type="submit" look="main" busy={report.isPending}>
          {text.send}
        </Button>
      </form>
    </Dialog>
  );
}

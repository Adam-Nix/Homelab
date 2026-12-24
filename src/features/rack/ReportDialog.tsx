import { useRef, useState } from 'react';
import { ReportReason } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { Choice, TextArea } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { isSignedOut, SignedOutHint } from '~/features/auth/SignedOutHint';
import { useToasts } from '~/components/Toasts';
import { focusError } from '~/features/privacy-check/focus';
import { messages as privacy } from '~/features/privacy-check/messages';
import { ApiError, problemTypes } from '~/api/errors';
import { messages } from './dialog-messages';
import { isTooMany, useReport } from './use-report';

const text = messages.reportDialog;
const reasons = ReportReason.options.map((value) => ({ value, label: text.reasons[value] }));

interface ReportDialogProps {
  owner: PersonRef;
  linkKey?: string;
  onClose: () => void;
}

export default function ReportDialog({ owner, linkKey, onClose }: ReportDialogProps) {
  const { say } = useToasts();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [asked, setAsked] = useState(false);
  const [detail, setDetail] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const report = useReport(() => {
    say(text.done);
    onClose();
  });
  // Trying again would fail for ever, so this one says what is wrong, beside the text itself.
  const secret = report.error instanceof ApiError && report.error.problem.type === problemTypes.looksSecret;

  return (
    <Dialog title={text.title(owner.displayName)} onClose={onClose}>
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!reason) {
            setAsked(true);
            form.current?.querySelector('input')?.focus();
            return;
          }
          report.mutate(
            { handle: owner.handle, key: linkKey, reason, detail },
            { onError: () => form.current && focusError(form.current) },
          );
        }}
      >
        <Choice
          legend={text.reason}
          name="reason"
          value={reason}
          options={reasons}
          onChange={setReason}
          error={asked && !reason ? text.chooseReason : null}
        />
        <TextArea
          label={text.detail}
          maxLength={280}
          value={detail}
          onChange={(event) => {
            setDetail(event.target.value);
            if (secret) report.reset();
          }}
          error={secret ? privacy.blocked : null}
        />
        <SignedOutHint error={report.error} />
        {report.error && !secret && !isSignedOut(report.error) && (
          <Hint tone="error">{isTooMany(report.error) ? text.tooMany : text.failed}</Hint>
        )}
        <Button type="submit" look="main" busy={report.isPending}>
          {text.send}
        </Button>
      </form>
    </Dialog>
  );
}

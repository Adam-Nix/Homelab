import type { NotificationKind, Settings } from '~/api/contract/account';
import { Checkbox } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { describeError } from '../auth/describe-error';
import { messages } from './messages';
import { Section, Status } from './Section';
import { useSaveSettings } from './use-save-settings';

const text = messages.notifications;
// The messages have one line for each kind, and the compiler checks that none is missing.
const kinds = Object.keys(text.kinds) as NotificationKind[];

export function NotificationsSection({ settings }: { settings: Settings }) {
  const save = useSaveSettings();
  // While a change is on its way the box already shows it.
  const value = { ...settings.notifications, ...(save.isPending ? save.variables.notifications : {}) };
  const set = (key: keyof Settings['notifications'], on: boolean) =>
    save.mutate({ notifications: { [key]: on } });

  return (
    <Section id="notifications" title={text.title}>
      <p>{text.lead}</p>
      <div>
        {kinds.map((kind) => (
          <Checkbox
            key={kind}
            label={text.kinds[kind]}
            checked={value[kind]}
            onChange={(event) => set(kind, event.target.checked)}
          />
        ))}
        <Checkbox
          label={text.roundup}
          hint={settings.email ? text.roundupHint : text.noEmail}
          checked={value.weeklyRoundupEmail && settings.email !== null}
          disabled={settings.email === null}
          onChange={(event) => set('weeklyRoundupEmail', event.target.checked)}
        />
      </div>
      {/* The push switch (PushSettings from features/pwa) goes here. */}
      {save.error && <Hint tone="error">{describeError(save.error)}</Hint>}
      <Status>{save.isSuccess && messages.saved}</Status>
    </Section>
  );
}

import type { NotificationKind, Settings } from '~/api/contract/account';
import { Checkbox } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { PushSettings } from '../pwa/PushSettings';
import { ProblemHint } from '../auth/ProblemHint';
import { messages } from './messages';
import { Section, Status } from './Section';
import styles from './settings.module.css';
import { useSaveSettings } from './use-save-settings';

const text = messages.notifications;
// The messages have one line for each kind, and the compiler checks that none is missing.
const kinds = Object.keys(text.kinds) as NotificationKind[];

export function NotificationsSection({ settings }: { settings: Settings }) {
  const save = useSaveSettings();
  const hydrated = useHydrated();
  const value = settings.notifications;
  const set = (key: keyof Settings['notifications'], on: boolean) =>
    save.mutate({ notifications: { [key]: on } });

  return (
    <Section id="notifications" title={text.title}>
      <p>{text.lead}</p>
      <fieldset className={styles.fields} disabled={!hydrated}>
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
      </fieldset>
      {save.failure && <ProblemHint error={save.failure} />}
      <Status>{save.isSuccess && !save.failure && messages.saved}</Status>
      <PushSettings />
    </Section>
  );
}

import type { Preferences } from '~/app/preferences';
import { usePreferences } from '~/app/PreferencesProvider';
import { Checkbox, Choice } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { messages } from './messages';
import { Section } from './Section';
import styles from './settings.module.css';

const text = messages.appearance;
const choices = ['theme', 'contrast', 'motion', 'text', 'spacing'] as const;

export function AppearanceSection() {
  const { preferences, change } = usePreferences();
  const hydrated = useHydrated();
  return (
    <Section id="appearance" title={text.title}>
      <p>{text.remembered}</p>
      <fieldset className={styles.fields} disabled={!hydrated}>
        <div className={styles.choices}>
          {choices.map((name) => (
            <Choice
              key={name}
              legend={text[name].legend}
              name={name}
              value={preferences[name]}
              // The labels are keyed by exactly the values this preference can take.
              options={Object.entries(text[name].options).map(([value, label]) => ({
                value: value as Preferences[typeof name],
                label,
              }))}
              onChange={(value) => change({ [name]: value })}
            />
          ))}
        </div>
        <div>
          <Checkbox
            label={text.links}
            checked={preferences.links === 'underlined'}
            onChange={(event) => change({ links: event.target.checked ? 'underlined' : 'standard' })}
          />
          <Checkbox
            label={text.shortcuts}
            hint={text.shortcutsHint}
            checked={preferences.shortcuts === 'on'}
            onChange={(event) => change({ shortcuts: event.target.checked ? 'on' : 'off' })}
          />
        </div>
      </fieldset>
    </Section>
  );
}

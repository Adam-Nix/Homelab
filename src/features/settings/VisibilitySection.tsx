import { useState } from 'react';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Choice } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { useMyRack } from '~/offline/use-my-rack';
import { ProblemHint } from '../auth/ProblemHint';
import { PublicCaution } from '../privacy-check/PublicCaution';
import { CopyField } from '../rack/ShareDialog';
import { visibilityOptions } from '~/messages/vocabulary';
import { messages } from './messages';
import { Section, Status } from './Section';
import styles from './settings.module.css';

const text = messages.visibility;

export function VisibilitySection() {
  const { rack, edit, keptAfterReload } = useMyRack();
  const hydrated = useHydrated();
  const { origin } = useSite();
  const [chosen, setChosen] = useState(rack.visibility);
  const [state, setState] = useState<{ busy?: true; said?: 'saved' | 'waiting'; error?: unknown }>({});

  async function save() {
    setState({ busy: true });
    try {
      const outcome = await edit({ kind: 'rack', input: { visibility: chosen } });
      setState({ said: outcome.status });
    } catch (error) {
      setState({ error });
    }
  }

  /** Saved at once, as the button says. */
  async function linkOnly() {
    setState({});
    try {
      await edit({ kind: 'rack', input: { visibility: 'link' } });
      setChosen('link');
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <Section id="visibility" title={text.title}>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset className={styles.fields} disabled={!hydrated}>
          <Choice
            legend={text.legend}
            name="visibility"
            value={chosen}
            options={visibilityOptions}
            onChange={(value) => {
              setChosen(value);
              setState({});
            }}
          />
          <PublicCaution
            apps={rack.items.map((item) => item.app)}
            visibility={chosen}
            onLinkOnly={() => void linkOnly()}
          />
          {rack.visibility === 'link' && (
            <CopyField
              label={text.linkLabel}
              value={`${origin}/@${rack.owner.handle}?key=${rack.linkKey}`}
              action={text.copy}
            />
          )}
        </fieldset>
        {state.error !== undefined && <ProblemHint error={state.error} />}
        <Button type="submit" look="main" busy={state.busy} disabled={!hydrated}>
          {text.save}
        </Button>
        <Status>
          {state.said === 'saved' && messages.saved}
          {state.said === 'waiting' && (keptAfterReload ? text.waiting : text.unkept)}
        </Status>
      </form>
    </Section>
  );
}

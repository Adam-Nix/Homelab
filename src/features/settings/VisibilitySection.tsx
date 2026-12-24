import { useState } from 'react';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Choice } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { useMyRack } from '~/offline/use-my-rack';
import { ProblemHint } from '../auth/ProblemHint';
import { ChooseVersion } from '../privacy-check/ChooseVersion';
import { PublicCaution } from '../privacy-check/PublicCaution';
import { SignInToSend } from '../privacy-check/SignInToSend';
import { useUnsentVisibility } from '../privacy-check/use-unsent-visibility';
import { HiddenNotice } from '../rack/HiddenNotice';
import { CopyField } from '../rack/ShareDialog';
import { visibilityOptions } from '~/messages/vocabulary';
import { messages } from './messages';
import { Section, Status } from './Section';
import styles from './settings.module.css';

const text = messages.visibility;

export function VisibilitySection() {
  const { rack, edit, keptAfterReload, signInNeeded, conflict } = useMyRack();
  // The screen already shows a waiting change as made. Others do not see it yet.
  const unsent = useUnsentVisibility();
  const hydrated = useHydrated();
  const { origin } = useSite();
  // Only what the person picked: the rack itself can still change under the form.
  const [picked, setPicked] = useState<typeof rack.visibility | null>(null);
  const chosen = picked ?? rack.visibility;
  const [state, setState] = useState<{ busy?: true; saved?: boolean; error?: unknown }>({});

  async function save() {
    setState({ busy: true });
    try {
      const outcome = await edit({ kind: 'rack', input: { visibility: chosen } });
      setPicked(null);
      setState({ saved: outcome.status === 'saved' });
    } catch (error) {
      setState({ error });
    }
  }

  /** Saved at once, as the button says. */
  async function linkOnly() {
    setState({});
    try {
      await edit({ kind: 'rack', input: { visibility: 'link' } });
      setPicked(null);
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <Section id="visibility" title={text.title}>
      <HiddenNotice hidden={rack.hidden} />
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
              setPicked(value);
              setState({});
            }}
          />
          <PublicCaution
            signInShown={signInNeeded}
            apps={rack.items.map((item) => item.app)}
            visibility={chosen}
            onLinkOnly={() => void linkOnly()}
          />
          {rack.visibility === 'link' && !unsent && !rack.hidden && (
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
          {unsent
            ? !conflict && unsent.told && (keptAfterReload ? text.waiting : text.unkept)
            : state.saved && messages.saved}
        </Status>
        {unsent && conflict && <ChooseVersion />}
        {signInNeeded && (
          <div role="alert">
            <Hint tone="warning">
              <SignInToSend kept={keptAfterReload} />
            </Hint>
          </div>
        )}
      </form>
    </Section>
  );
}

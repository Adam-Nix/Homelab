import { useState } from 'react';
import { useSite } from '~/app/site';
import { Button } from '~/components/Button';
import { Choice } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { useMyRack } from '~/offline/use-my-rack';
import { describeError } from '../auth/describe-error';
import { CopyField } from '../rack/ShareDialog';
import { visibilityOptions } from '../welcome/visibility';
import { messages } from './messages';
import { Section, Status } from './Section';

const text = messages.visibility;

export function VisibilitySection() {
  const { rack, edit } = useMyRack();
  const { origin } = useSite();
  const [chosen, setChosen] = useState(rack.visibility);
  const [state, setState] = useState<{ busy?: true; said?: string; error?: string }>({});

  async function save() {
    setState({ busy: true });
    try {
      const outcome = await edit({ kind: 'rack', input: { visibility: chosen } });
      setState({ said: outcome.status === 'waiting' ? text.waiting : messages.saved });
    } catch (error) {
      setState({ error: describeError(error) });
    }
  }

  return (
    <Section id="visibility" title={text.title}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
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
        {rack.visibility === 'link' && (
          <CopyField
            label={text.linkLabel}
            value={`${origin}/@${rack.owner.handle}?key=${rack.linkKey}`}
            action={text.copy}
          />
        )}
        {state.error && <Hint tone="error">{state.error}</Hint>}
        <Button type="submit" look="main" busy={state.busy}>
          {text.save}
        </Button>
        <Status>{state.said}</Status>
      </form>
    </Section>
  );
}

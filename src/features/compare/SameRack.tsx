import { ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { ChangeSides } from './ChangeSides';
import { messages } from './messages';

/** Comparing someone with themselves. Nothing is looked up, so it says nothing about them. */
export function SameRack({ handle }: { handle: string }) {
  return (
    <>
      <State
        icon="compare"
        level={1}
        title={messages.self.title}
        actions={<ButtonLink to={`/@${handle}`}>{messages.self.see}</ButtonLink>}
      >
        <p>{messages.self.body(handle)}</p>
      </State>
      <ChangeSides a={handle} b="" />
    </>
  );
}

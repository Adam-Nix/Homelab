import { ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { messages } from './messages';

const text = messages.already;

export function AlreadyIn({ name, next }: { name: string; next: string }) {
  return (
    <State
      icon="key"
      level={1}
      title={text.title(name)}
      actions={
        <>
          <ButtonLink look="main" to={next}>
            {text.onward}
          </ButtonLink>
          <ButtonLink to="/settings">{text.settings}</ButtonLink>
        </>
      }
    >
      <p>{text.text}</p>
    </State>
  );
}

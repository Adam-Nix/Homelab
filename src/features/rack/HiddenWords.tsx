import { appConfig } from '~/app.config';
import { Hint } from '~/components/Notice';

/** Its own wording lives here too, so that it arrives only with the notice. */
export default function HiddenWords() {
  return (
    <div>
      <Hint tone="warning">A moderator has hidden your homelab. Only you can see it.</Hint>
      <p>
        To ask about it, open an issue in the{' '}
        <a href={appConfig.sourceUrl} rel="noopener noreferrer">
          source repository
        </a>
        . Issues there are public.
      </p>
    </div>
  );
}

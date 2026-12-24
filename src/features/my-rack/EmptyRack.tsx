import { Button } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import { appRefOf, useCatalogue } from '~/features/add-app/catalogue';
import { addInputFor } from '~/features/add-app/custom-app';
import type { MyRackState } from '~/offline/rack-edit';
import styles from './EditorPage.module.css';
import { messages } from './messages';
import { useEdit } from './use-edit';

const text = messages.empty;
const common = [
  'jellyfin',
  'immich',
  'home-assistant',
  'adguard-home',
  'vaultwarden',
  'nextcloud',
  'uptime-kuma',
  'paperless-ngx',
];

/**
 * Somewhere to start: one of the usual first apps. These are only offers, so nothing is said here
 * about what running them would show. The visibility panel does that once one is in the rack.
 */
export function EmptyRack({ state }: { state: MyRackState }) {
  const catalogue = useCatalogue().data ?? [];
  const offers = common.flatMap((slug) => catalogue.find((app) => app.slug === slug) ?? []);
  const { run, busy } = useEdit(state);
  const { say } = useToasts();

  return (
    <div className={styles.empty}>
      {/* The blank rack above is the picture, and the header holds Add and Import. */}
      <h2>{text.title}</h2>
      <p>{text.body}</p>
      {offers.length > 0 && (
        <>
          <h3>{text.common}</h3>
          <ul role="list" className={styles.common}>
            {offers.map((entry) => {
              const app = appRefOf(entry);
              return (
                <li key={app.id}>
                  <Button
                    icon={app.category}
                    busy={busy}
                    aria-label={text.addCommon(app.name)}
                    onClick={() => {
                      // These offers go with the first app, so focus moves to the top.
                      document.querySelector('h1')?.focus();
                      void run(
                        { kind: 'add', input: addInputFor(app), app },
                        messages.failed.add(app.name),
                      ).then((done) => done && say(messages.added(app.name)));
                    }}
                    data-needs-script
                  >
                    {app.name}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

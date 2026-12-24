import { Button, ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { useToasts } from '~/components/Toasts';
import { appRefOf, useCatalogue } from '~/features/add-app/catalogue';
import { addInputFor } from '~/features/add-app/custom-app';
import { PublicCaution } from '~/features/privacy-check/PublicCaution';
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

/** Somewhere to start: add, import, or take one of the usual first apps. */
export function EmptyRack({ state }: { state: MyRackState }) {
  const catalogue = useCatalogue().data ?? [];
  const offers = common.flatMap((slug) => catalogue.find((app) => app.slug === slug) ?? []);
  const { run, busy } = useEdit(state);
  const { say } = useToasts();

  return (
    <div>
      <State
        icon="rack"
        title={text.title}
        actions={
          <>
            <ButtonLink look="main" to="/my-rack/add" icon="add">
              {messages.add}
            </ButtonLink>
            <ButtonLink to="/my-rack/import" icon="documents">
              {messages.import}
            </ButtonLink>
          </>
        }
      >
        <p>{text.body}</p>
      </State>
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
          <PublicCaution
            apps={offers}
            visibility={state.rack.visibility}
            onLinkOnly={() =>
              void run({ kind: 'rack', input: { visibility: 'link' } }, messages.failed.setting)
            }
          />
        </>
      )}
    </div>
  );
}

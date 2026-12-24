import { type GetApi, queries } from '~/api/queries';
import { RouteError } from '~/app/RouteError';
import { loadInBrowser } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { appConfig } from '~/app.config';
import { JoinPage } from '~/features/invite/JoinPage';
import { messages } from '~/features/invite/messages';
import type { Route } from './+types/join';

const build = (code: string) => (api: GetApi) => [queries.invitePreview(api, code)];
const readCode = (code: string) => code.toUpperCase();
/** A code that cannot be checked still gets a page, which says so and offers to sign up without it. */
const anyway = (thrown: unknown) => ({
  dehydrated: null,
  // What `loadOnServer` throws carries the status the service answered with.
  failure: (thrown as { init?: { status?: number } }).init?.status ?? 500,
});

export const loader = ({ request, params }: Route.LoaderArgs) =>
  loadOnServer(request, build(readCode(params.code)))
    .then((loaded) => ({ ...loaded, failure: undefined }))
    .catch(anyway);
export const clientLoader = ({ params }: Route.ClientLoaderArgs) =>
  loadInBrowser(build(readCode(params.code)))
    .then((loaded) => ({ ...loaded, failure: undefined }))
    .catch(anyway);
export const meta = () => [
  { title: `${messages.join.plainTitle} · ${appConfig.name}` },
  { name: 'robots', content: 'noindex' },
];

export default function JoinRoute({ params, loaderData }: Route.ComponentProps) {
  return <JoinPage code={readCode(params.code)} failure={loaderData.failure} />;
}

export function ErrorBoundary() {
  return <RouteError />;
}

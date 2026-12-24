import { answer } from '~/api/gateway.server';
import type { Route } from './+types/api';

/** Everything under `/v1` goes to the service, mock or real, exactly as it arrived. */
export const loader = ({ request }: Route.LoaderArgs) => answer(request);
export const action = ({ request }: Route.ActionArgs) => answer(request);

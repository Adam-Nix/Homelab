import { redirect } from 'react-router';
import { movedPath } from '~/rules/moved-path';
import type { Route } from './+types/my-rack-moved';

/** `/my-rack` and the pages under it are now at `/my-homelab`. */
export const loader = ({ request }: Route.LoaderArgs) => {
  const { pathname, search } = new URL(request.url);
  // React Router asks for a page's data at the same address with this ending.
  const page = pathname.replace(/\.data$/, '');
  return redirect((movedPath(page) ?? '/my-homelab') + search, 301);
};

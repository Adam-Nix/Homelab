import type { Route } from '../router';
import { accountRoutes } from './account';
import { authRoutes } from './auth';
import { catalogueRoutes } from './catalogue';
import { listRoutes } from './lists';
import { moderationRoutes } from './moderation';
import { myRackRoutes } from './my-rack';
import { rackRoutes } from './racks';

/** Every operation the service answers. A test checks that none is missing. */
export const routes: Route[] = [
  ...authRoutes,
  ...catalogueRoutes,
  ...rackRoutes,
  ...myRackRoutes,
  ...listRoutes,
  ...accountRoutes,
  ...moderationRoutes,
];

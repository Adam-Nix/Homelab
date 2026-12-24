import { accountRoutes } from './handlers/account';
import { authRoutes } from './handlers/auth';
import { catalogueRoutes } from './handlers/catalogue';
import { feedRoutes } from './handlers/feed';
import { followingRoutes } from './handlers/following';
import { inviteRoutes } from './handlers/invites';
import { moderationRoutes } from './handlers/moderation';
import { myRackRoutes } from './handlers/my-rack';
import { pushRoutes } from './handlers/push';
import { rackRoutes } from './handlers/racks';
import { wantRoutes } from './handlers/wants';
import type { Route } from './router';

/** Every operation the mock answers. A test checks that none is missing. */
export const routes: Route[] = [
  ...authRoutes,
  ...catalogueRoutes,
  ...rackRoutes,
  ...myRackRoutes,
  ...wantRoutes,
  ...followingRoutes,
  ...feedRoutes,
  ...accountRoutes,
  ...inviteRoutes,
  ...pushRoutes,
  ...moderationRoutes,
];

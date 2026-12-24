import { type RouteConfig, route } from '@react-router/dev/routes';

export default [
  // `/@handle` needs a whole segment, so the route itself checks for the "@".
  route(':at', 'routes/rack.tsx'),
  route('v1/*', 'routes/api.ts'),
] satisfies RouteConfig;

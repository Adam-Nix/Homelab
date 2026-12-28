import { type RouteConfig, index, prefix, route } from '@react-router/dev/routes';

const pages = ['help', 'about', 'privacy', 'terms', 'accessibility', 'changelog'];

export default [
  index('routes/home.tsx'),
  route('explore', 'routes/explore.tsx'),
  route('apps/:slug', 'routes/app.tsx'),
  route('compare/:a/:b', 'routes/compare.tsx'),
  ...pages.map((page) => route(page, `routes/pages/${page}.tsx`)),

  route('sign-in', 'routes/sign-in.tsx'),
  route('sign-up', 'routes/sign-up.tsx'),
  route('auth/email', 'routes/email-link.tsx'),
  route('join/:code', 'routes/join.tsx'),
  route('welcome', 'routes/welcome.tsx'),

  ...prefix('my-homelab', [
    index('routes/my-rack.tsx'),
    route('add', 'routes/my-rack-add.tsx'),
    route('import', 'routes/my-rack-import.tsx'),
    route('preview', 'routes/my-rack-preview.tsx'),
  ]),
  // Where these pages were until December 2026. Links and installed apps still lead there.
  route('my-rack/*', 'routes/my-rack-moved.ts'),
  route('want-to-try', 'routes/want-to-try.tsx'),
  route('roundup', 'routes/roundup.tsx'),
  route('notifications', 'routes/notifications.tsx'),
  route('invite', 'routes/invite.tsx'),
  route('settings', 'routes/settings.tsx'),
  route('moderation', 'routes/moderation.tsx'),

  route('offline', 'routes/offline.tsx'),
  route('share-target', 'routes/share-target.tsx'),

  route('manifest.webmanifest', 'routes/manifest.ts'),
  route('og/:file', 'routes/rack-image.ts'),
  route('badge/:file', 'routes/badge.ts'),
  route('v1/*', 'routes/api.ts'),

  // `/@handle` needs a whole segment, so the route itself checks for the "@".
  route(':at', 'routes/rack.tsx'),
] satisfies RouteConfig;

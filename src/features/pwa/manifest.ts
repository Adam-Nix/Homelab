/** The web app manifest. Built from the app's settings, so the name lives in one place. */
import { appConfig } from '~/app.config';
import screenshots from './screenshots.json';

const png = (src: string, size: number, purpose?: 'maskable') => ({
  src,
  sizes: `${size}x${size}`,
  type: 'image/png',
  ...(purpose ? { purpose } : {}),
});

const shortcut = (name: string, url: string, icon: string) => ({
  name,
  url,
  icons: [png(`/icons/shortcut-${icon}.png`, 96)],
});

/** `share` is left out while the worker is switched off, as only the worker can take shared text. */
export function manifest({ share }: { share: boolean }) {
  return {
    id: '/',
    name: appConfig.name,
    short_name: appConfig.shortName,
    description: appConfig.description,
    lang: 'en-IE',
    start_url: '/my-homelab?source=app',
    scope: '/',
    display: 'standalone',
    theme_color: appConfig.themeColour.light,
    background_color: appConfig.themeColour.light,
    categories: ['productivity', 'utilities'],
    icons: [
      png('/icons/icon-192.png', 192),
      png('/icons/icon-512.png', 512),
      png('/icons/maskable-192.png', 192, 'maskable'),
      png('/icons/maskable-512.png', 512, 'maskable'),
    ],
    shortcuts: [
      shortcut('My homelab', '/my-homelab', 'rack'),
      shortcut('Add an app', '/my-homelab/add', 'add'),
      shortcut('Explore', '/explore', 'explore'),
    ],
    // Written by scripts/take-manifest-screenshots.ts.
    screenshots: screenshots.map(({ file, ...about }) => ({
      src: `/icons/screenshots/${file}.png`,
      type: 'image/png',
      ...about,
    })),
    ...(share
      ? {
          share_target: {
            // POST so the worker receives it. Shared text never goes into an address.
            action: '/share-target',
            method: 'POST',
            enctype: 'multipart/form-data',
            params: {
              title: 'title',
              text: 'text',
              url: 'url',
              files: [
                { name: 'file', accept: ['.yml', '.yaml', 'application/yaml', 'text/yaml', 'text/plain'] },
              ],
            },
          },
        }
      : {}),
  };
}

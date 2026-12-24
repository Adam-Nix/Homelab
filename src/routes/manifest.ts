import { manifest } from '~/features/pwa/manifest';

export function loader() {
  return Response.json(manifest({ share: process.env.SW_OFF !== '1' }), {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' },
  });
}

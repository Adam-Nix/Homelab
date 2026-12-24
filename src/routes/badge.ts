import { badgeSvg } from '~/features/rack-image/badge-svg';
import { publicPicture } from '~/features/rack-image/public-picture.server';
import type { Route } from './+types/badge';

/** `/badge/:handle.svg`, for a README. */
export const loader = ({ request, params }: Route.LoaderArgs) =>
  publicPicture({
    request,
    file: params.file,
    extension: 'svg',
    type: 'image/svg+xml; charset=utf-8',
    draw: (rack) => badgeSvg(rack.owner.displayName, rack.items.length),
    encode: (_, svg) => Promise.resolve(new TextEncoder().encode(svg)),
  });

import { publicPicture } from '~/features/rack-image/public-picture.server';
import { rackSvg } from '~/features/rack-image/rack-svg';
import { renderPng } from '~/features/rack-image/render.server';
import type { Route } from './+types/rack-image';

/** `/og/:handle.png`, the picture shown where a rack is linked. */
export const loader = ({ request, params }: Route.LoaderArgs) =>
  publicPicture({
    request,
    file: params.file,
    extension: 'png',
    type: 'image/png',
    draw: rackSvg,
    encode: renderPng,
  });

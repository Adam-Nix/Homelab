import { renderAsync } from '@resvg/resvg-js';
import { fontFiles } from './fonts.server';
import { renderQueue } from './render-queue';

let fonts: string[] | undefined;

export const renderPng = renderQueue(
  async (svg) => {
    fonts ??= fontFiles();
    const image = await renderAsync(svg, {
      font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Archivo SemiBold' },
    });
    return image.asPng();
  },
  { atOnce: 2, waiting: 20, keep: 100 },
);

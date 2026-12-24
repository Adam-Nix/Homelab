import type { CatalogueApp } from '~/api/contract/catalogue';

/** Publishers who repackage other people's apps under the app's own name. */
const repackagers = /^(?:linuxserver|hotio)\//;

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const basename = (image: string) => image.slice(image.lastIndexOf('/') + 1);

function find(image: string, catalogue: CatalogueApp[]) {
  const exact = catalogue.find((app) => app.images.includes(image));
  if (exact) return exact;
  const short = plain(basename(image));
  return (
    catalogue.find((app) => plain(app.slug) === short || plain(app.name) === short) ??
    (repackagers.test(image)
      ? catalogue.find((app) => app.images.some((known) => plain(basename(known)) === short))
      : undefined)
  );
}

/** Which images are apps we know, in the order they appear, and which are not. */
export function matchImages(images: string[], catalogue: CatalogueApp[]) {
  const found = new Map<string, CatalogueApp>();
  const unmatched: string[] = [];
  for (const image of images) {
    const app = find(image, catalogue);
    if (app) found.set(app.id, app);
    else unmatched.push(image);
  }
  return { found: [...found.values()], unmatched };
}

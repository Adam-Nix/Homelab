import { describe, expect, it } from 'vitest';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { matchImages } from './match';

const app = (slug: string, name: string, images: string[]): CatalogueApp => ({
  id: slug,
  slug,
  name,
  images,
  summary: '',
  category: 'other',
  cable: 'grey',
  caution: null,
});
const catalogue = [
  app('jellyfin', 'Jellyfin', ['jellyfin/jellyfin']),
  app('home-assistant', 'Home Assistant', ['home-assistant/home-assistant']),
  app('vaultwarden', 'Vaultwarden', ['vaultwarden/server']),
];

describe('matchImages', () => {
  it('matches listed names, repackaged ones and plain names, once each', () => {
    const { found, unmatched } = matchImages(
      ['jellyfin/jellyfin', 'linuxserver/jellyfin', 'hotio/homeassistant', 'vaultwarden'],
      catalogue,
    );
    expect(found.map((one) => one.slug)).toEqual(['jellyfin', 'home-assistant', 'vaultwarden']);
    expect(unmatched).toEqual([]);
  });

  it('leaves helpers unmatched, including a bare "server"', () => {
    expect(matchImages(['redis', 'acme/server'], catalogue)).toEqual({
      found: [],
      unmatched: ['redis', 'acme/server'],
    });
  });
});

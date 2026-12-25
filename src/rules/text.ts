import { Cable } from '~/api/contract/catalogue';

/** Lower-cases and strips accents, for searching. */
export const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Always the same colour for the same name. */
export const cableFor = (name: string) => {
  let hash = 0;
  for (const char of fold(name)) hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) >>> 0;
  return Cable.options[hash % Cable.options.length] ?? 'grey';
};

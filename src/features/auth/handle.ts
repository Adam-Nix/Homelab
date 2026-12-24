const longest = 30;

/** A handle made from a name: plain letters, numbers and single hyphens. */
export function suggestHandle(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .slice(0, longest)
      // Cutting to length can leave a hyphen at the end.
      .replace(/-+$/, '')
  );
}

/**
 * The contract's rule, written again so the schema library stays out of pages
 * that visitors load. A test holds the two together.
 */
export const isHandle = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/.test(value);

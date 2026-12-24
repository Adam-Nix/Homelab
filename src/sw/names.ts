/**
 * Cache names shared by the worker and the pages that read them. Everything that
 * holds something about a person starts with `private-`, which is what
 * `clearPrivateData()` and the worker delete.
 */
export const privatePrefix = 'private-';

export const cacheNames = {
  /** Who the worker last saw signed in. Goes with everything else private. */
  account: 'private-account',
  /** Answers about your own account, and lists of racks. */
  data: 'private-data',
  /** Answers about racks you looked at. */
  racks: 'private-racks',
  /** Saved pages of racks you looked at. */
  rackPages: 'private-rack-pages',
  /** Every other saved page. */
  pages: 'private-pages',
  /** The catalogue as a signed-out visitor sees it. */
  catalogue: 'catalogue',
  /** A little of what was shared to the app, while its owner signs in. Outlives a change of account. */
  shared: 'shared-text',
  /** The previous release's scripts, for tabs that are still running it. */
  previousAssets: 'previous-assets',
  shellPrefix: 'shell-',
} as const;

export const accountKey = '/__account';
export const changedKey = '/__changed';
export const sharedKey = '/__shared';

/** When a saved answer was stored. */
export const storedAtHeader = 'X-Stored-At';
/** Added only to an answer that comes from the saved copy. */
export const savedAtHeader = 'X-Saved-At';

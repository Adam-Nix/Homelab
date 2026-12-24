import type { AppRef } from '~/api/contract/catalogue';

/** Lower-cases and strips accents, as the service does when it looks for duplicates. */
export const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * What makes two entries the same app. Someone's own apps get a new id from the
 * service, so those are recognised by name.
 */
export const appKey = (app: AppRef) => (app.slug === null ? `name:${fold(app.name)}` : app.id);

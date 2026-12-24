/**
 * Text handed over by the system share sheet, given once. The installable app's
 * service worker fills this in; until then nothing is ever shared.
 */
export function takeSharedText(): Promise<string | null> {
  return Promise.resolve(null);
}

/** Settings read when the server starts. See `.env.example`. */
const asked = process.env.API_MODE ?? 'mock';
// Practice mode lets anyone sign in as anyone, so a slip in the spelling must not lead there.
if (asked !== 'real' && asked !== 'mock') throw new Error('API_MODE has to be "real" or "mock"');
const mode = asked;
const apiOrigin = process.env.API_ORIGIN ?? '';

if (mode === 'real' && !/^https?:\/\//.test(apiOrigin)) {
  throw new Error('API_MODE is "real", so API_ORIGIN must be set, for example https://api.example.com');
}

export const env = {
  mode,
  apiOrigin,
  /** Public address of this site, used in link previews. Falls back to the request's own origin.
   * Like the service, it takes several with commas between, and the first is the usual one. */
  siteOrigin: process.env.SITE_ORIGIN?.split(',')[0]?.trim() ?? '',
} as const;

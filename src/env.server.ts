/** Settings read when the server starts. See `.env.example`. */
const mode = process.env.API_MODE === 'real' ? 'real' : 'mock';
const apiOrigin = process.env.API_ORIGIN ?? '';

if (mode === 'real' && !/^https?:\/\//.test(apiOrigin)) {
  throw new Error('API_MODE is "real", so API_ORIGIN must be set, for example https://api.example.com');
}

export const env = {
  mode,
  apiOrigin,
  /** Public address of this site, used in link previews. Falls back to the request's own origin. */
  siteOrigin: process.env.SITE_ORIGIN ?? '',
} as const;

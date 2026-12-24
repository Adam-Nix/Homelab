import * as z from 'zod/mini';

/** Kept in a plain cookie on this device, so the server can apply them before the first paint. */
const Preferences = z.object({
  theme: z.catch(z.enum(['system', 'light', 'dark']), 'system'),
  contrast: z.catch(z.enum(['system', 'more', 'standard']), 'system'),
  motion: z.catch(z.enum(['system', 'less', 'full']), 'system'),
  text: z.catch(z.enum(['standard', 'large', 'larger', 'largest']), 'standard'),
  spacing: z.catch(z.enum(['standard', 'extra']), 'standard'),
  links: z.catch(z.enum(['standard', 'underlined']), 'standard'),
  shortcuts: z.catch(z.enum(['on', 'off']), 'on'),
});
export type Preferences = z.infer<typeof Preferences>;

const cookieName = 'prefs';
export const defaultPreferences = Preferences.parse({});

export function readPreferences(cookieHeader: string | null): Preferences {
  const raw = cookieHeader
    ?.split('; ')
    .find((part) => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  return Preferences.parse(Object.fromEntries(new URLSearchParams(decodeURIComponent(raw ?? ''))));
}

/** The `data-` attributes that the tokens react to. */
export function preferenceAttributes(preferences: Preferences) {
  const { theme, contrast, motion, text, spacing, links } = preferences;
  const off = (value: string) => (value === 'system' || value === 'standard' ? undefined : value);
  return {
    'data-theme': off(theme),
    // "standard" matters here: it overrides a system request for more contrast.
    'data-contrast': contrast === 'system' ? undefined : contrast,
    'data-motion': off(motion),
    'data-text': off(text),
    'data-spacing': off(spacing),
    'data-links': off(links),
  };
}

export function savePreferences(preferences: Preferences) {
  const changed = Object.entries(preferences).filter(
    ([key, value]) => defaultPreferences[key as keyof Preferences] !== value,
  );
  const value = encodeURIComponent(new URLSearchParams(changed).toString());
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${cookieName}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

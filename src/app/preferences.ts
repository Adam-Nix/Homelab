/** The first choice of each is what applies until someone changes it. */
const choices = {
  theme: ['system', 'light', 'dark'],
  contrast: ['system', 'more', 'standard'],
  motion: ['system', 'less', 'full'],
  text: ['standard', 'large', 'larger', 'largest'],
  spacing: ['standard', 'extra'],
  links: ['standard', 'underlined'],
  shortcuts: ['on', 'off'],
} as const;

export type Preferences = { [K in keyof typeof choices]: (typeof choices)[K][number] };

const cookieName = 'prefs';

/** Kept in a plain cookie on this device, so the server can apply them before the first paint. */
export function readPreferences(cookieHeader: string | null): Preferences {
  const raw = cookieHeader
    ?.split('; ')
    .find((part) => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  const saved = new URLSearchParams(raw?.replaceAll('.', '&'));
  return Object.fromEntries(
    Object.entries(choices).map(([name, allowed]) => {
      const value = saved.get(name);
      return [name, allowed.find((choice) => choice === value) ?? allowed[0]];
    }),
  ) as Preferences;
}

export const defaultPreferences = readPreferences(null);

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
  // Every value is a plain word, so a dot is enough to keep them apart in a cookie.
  const value = changed.map((pair) => pair.join('=')).join('.');
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${cookieName}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

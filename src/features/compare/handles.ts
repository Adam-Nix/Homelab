/** What a handle looks like, with or without the "@" people tend to type. */
export const handlePattern = '@?[A-Za-z0-9][A-Za-z0-9\\-]{0,28}[A-Za-z0-9]';

/** The handle as the service knows it, or null when it cannot be one. */
export function readHandle(typed: string) {
  const handle = typed.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/.test(handle) ? handle : null;
}

export const comparePath = (a: string, b: string) => `/compare/${a}/${b}`;

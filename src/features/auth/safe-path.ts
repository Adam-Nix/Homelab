const fallbackPath = '/my-homelab';
/** The longest `next` the service accepts. */
const longest = 200;

function decoded(path: string) {
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

const unsafe = (path: string) => !path.startsWith('/') || path.startsWith('//') || /[\\\p{Cc}]/u.test(path);

/**
 * A path on this site, or the fallback. `next` arrives in the address, so
 * anyone can write it: nothing that a browser could read as another site passes.
 */
export function safePath(next: string | null | undefined, fallback = fallbackPath): string {
  if (!next || next.length > longest || unsafe(next)) return fallback;
  // What is encoded here may be decoded further along. The query and fragment are only data.
  const path = decoded(next.split(/[?#]/, 1)[0] ?? '');
  if (path === null || unsafe(path)) return fallback;
  // Dot segments can collapse into "//host", so check what the browser would make of it.
  const resolved = new URL(next, 'https://here.invalid');
  if (resolved.origin !== 'https://here.invalid' || resolved.pathname.startsWith('//')) return fallback;
  return next;
}

/** The page that makes an account, and where to go after it. */
export const signUpPath = (next?: string | null) =>
  next ? `/sign-up?next=${encodeURIComponent(next)}` : '/sign-up';

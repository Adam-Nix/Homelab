/** A path on this site, or the person's rack. Never another site. */
export function safeNext(next: string | undefined): string {
  const fine =
    next !== undefined &&
    next.startsWith('/') &&
    next[1] !== '/' &&
    next[1] !== '\\' &&
    !/\p{Cc}/u.test(next);
  return fine ? next : '/my-homelab';
}

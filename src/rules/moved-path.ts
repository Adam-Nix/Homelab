/** The new address of a page that was under `/my-rack`, or null for any other page. */
export function movedPath(pathname: string): string | null {
  const rest = /^\/my-rack(\/.*)?$/.exec(pathname);
  return rest ? `/my-homelab${rest[1] ?? ''}` : null;
}

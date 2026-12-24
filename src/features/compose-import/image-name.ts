/** `${NAME:-fallback}` stands for its fallback, which may hold another of the same. */
function withDefaults(reference: string): string {
  const next = reference.replace(/\$\{[A-Za-z_]\w*:?-([^{}]*)\}/g, '$1');
  return next === reference ? next : withDefaults(next);
}

/**
 * Cuts an image reference down to its repository name: no registry, tag, digest
 * or variable. Anything that is not shaped like a name is dropped, so nothing
 * else can slip out of a file through this door.
 */
export function imageName(reference: string): string | null {
  if (reference.length > 500) return null;
  // Variables go first, because their defaults contain colons of their own.
  const plain = withDefaults(reference.trim()).replace(/\$\{[^{}]*\}|\$[A-Za-z_]\w*/g, '');
  const [undigested = ''] = plain.split('@', 1);
  const parts = undigested.split('/').filter(Boolean);
  const last = parts.pop()?.split(':', 1)[0];
  if (!last) return null;
  const [host] = parts;
  if (host !== undefined && (/[.:]/.test(host) || host === 'localhost')) parts.shift();
  if (parts[0] === 'library') parts.shift();
  const name = [...parts, last].join('/').toLowerCase();
  return name.length <= 128 &&
    /^[a-z0-9]+(?:[._-]+[a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-]+[a-z0-9]+)*)*$/.test(name)
    ? name
    : null;
}

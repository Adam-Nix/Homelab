/** Names that would make somebody look like the people who run the site. Nobody can take these. */
const reserved = new Set([
  'admin',
  'administrator',
  'help',
  'homelab',
  'mod',
  'moderator',
  'moderators',
  'official',
  'root',
  'security',
  'staff',
  'support',
  'system',
  'team',
]);

export const isReserved = (handle: string) => reserved.has(handle);

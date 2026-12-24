/**
 * The little that has to outlive a cleared device, in storage every tab reads
 * at once. A handle and two flags: nothing anyone wrote, and no token.
 */
const account = 'homelab:account';
const cleared = 'homelab:cleared';
const pending = 'homelab:clear-pending';
const away = 'homelab:signed-out';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);
const set = (key: string, value: string | null) => {
  if (value === null) storage()?.removeItem(key);
  else storage()?.setItem(key, value);
};

export const marks = {
  lastSeen: () => storage()?.getItem(account) ?? null,
  clearPending: () => storage()?.getItem(pending) === 'yes',
  startClear: () => {
    set(cleared, 'yes');
    set(pending, 'yes');
  },
  finishClear: () => {
    set(account, null);
    set(pending, null);
  },
  /** The session ran out: whatever is stored from now on is stripped to what sending needs. */
  signedOut: () => storage()?.getItem(away) === 'yes',
  signOut: () => set(away, 'yes'),
  /** A live session has named this person, so their edits may be kept again. */
  adopt: (handle: string) => {
    set(account, handle);
    set(cleared, null);
    set(away, null);
  },
  /** False after a clear, and for anyone but the person last seen here. */
  mayKeep: (handle: string) =>
    storage()?.getItem(cleared) !== 'yes' && (storage()?.getItem(account) ?? handle) === handle,
};

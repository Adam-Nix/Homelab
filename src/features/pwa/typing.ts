/** Knows whether there is typing on the page that a reload would lose. */
type Field = HTMLInputElement | HTMLTextAreaElement;

const typed = new Set<Field>();

const textTypes = ['text', 'email', 'url', 'tel', 'number', 'password'];

const holdsTyping = (target: EventTarget | null): target is Field =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && textTypes.includes(target.type));

const noted = ({ target }: Event) => {
  if (holdsTyping(target)) typed.add(target);
};

const cleared = ({ target }: Event) => {
  for (const field of typed) if (field.form === target) typed.delete(field);
};

/**
 * Starts listening. Returns what to call to stop.
 *
 * A successful request says nothing about which form it saved, so none is
 * forgotten for it: a needless warning costs a press, a wrong reload loses words.
 */
export function watchTyping() {
  document.addEventListener('input', noted, true);
  document.addEventListener('reset', cleared, true);
  return () => {
    document.removeEventListener('input', noted, true);
    document.removeEventListener('reset', cleared, true);
    typed.clear();
  };
}

export function hasUnsavedTyping() {
  for (const field of typed) if (field.isConnected && field.value.trim()) return true;
  return false;
}

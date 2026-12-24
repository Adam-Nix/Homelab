/** Knows whether there is typing on the page that a reload would lose. */
const typed = new Set<HTMLInputElement | HTMLTextAreaElement>();

const textTypes = ['text', 'email', 'url', 'tel', 'number', 'password'];

const holdsTyping = (target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && textTypes.includes(target.type));

/** Starts listening. Returns what to call to stop. */
export function watchTyping() {
  const noted = ({ target }: Event) => {
    if (holdsTyping(target)) typed.add(target);
  };
  const sent = ({ target }: Event) => {
    for (const field of typed) if (field.form === target) typed.delete(field);
  };
  document.addEventListener('input', noted, true);
  document.addEventListener('submit', sent, true);
  document.addEventListener('reset', sent, true);
  return () => {
    document.removeEventListener('input', noted, true);
    document.removeEventListener('submit', sent, true);
    document.removeEventListener('reset', sent, true);
    typed.clear();
  };
}

export function hasUnsavedTyping() {
  for (const field of typed) if (field.isConnected && field.value.trim()) return true;
  return false;
}

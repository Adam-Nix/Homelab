/** Knows whether there is typing on the page that a reload would lose. */
type Field = HTMLInputElement | HTMLTextAreaElement;

const typed = new Set<Field>();
/** What each field held when its form was sent, until the save is known to have worked. */
const sent = new Map<Field, string>();

const textTypes = ['text', 'email', 'url', 'tel', 'number', 'password'];

const holdsTyping = (target: EventTarget | null): target is Field =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && textTypes.includes(target.type));

const noted = ({ target }: Event) => {
  if (holdsTyping(target)) typed.add(target);
};

const submitted = ({ target }: Event) => {
  for (const field of typed) if (field.form === target) sent.set(field, field.value);
};

const cleared = ({ target }: Event) => {
  for (const field of typed) if (field.form === target) typed.delete(field);
};

/** The browser client raises `app:saved` when the service accepts a change. */
const saved = () => {
  // Anything typed since sending is still unsaved.
  for (const [field, value] of sent) if (field.value === value) typed.delete(field);
  sent.clear();
};

/** Starts listening. Returns what to call to stop. */
export function watchTyping() {
  document.addEventListener('input', noted, true);
  document.addEventListener('submit', submitted, true);
  document.addEventListener('reset', cleared, true);
  window.addEventListener('app:saved', saved);
  return () => {
    document.removeEventListener('input', noted, true);
    document.removeEventListener('submit', submitted, true);
    document.removeEventListener('reset', cleared, true);
    window.removeEventListener('app:saved', saved);
    typed.clear();
    sent.clear();
  };
}

export function hasUnsavedTyping() {
  for (const field of typed) if (field.isConnected && field.value.trim()) return true;
  return false;
}

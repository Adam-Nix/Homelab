/** Puts focus in the first field with a message, once the message is on screen. */
export function focusError(within: HTMLElement) {
  // Usually the next frame. A slow device may take longer to draw it.
  const until = performance.now() + 1000;
  const look = () => {
    const field = within.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field) field.focus();
    else if (performance.now() < until) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

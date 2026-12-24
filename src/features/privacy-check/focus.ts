/** Once the message is on screen, puts focus in the first field that has one. */
export function focusError(within: HTMLElement) {
  requestAnimationFrame(() => within.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

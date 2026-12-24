export interface Shortcut {
  /** As `KeyboardEvent.key` reports it. */
  key: '/' | 'Escape' | '?';
  does: string;
  /** Escape is how every drawer and dialog closes, so turning shortcuts off leaves it. */
  optional: boolean;
}

export const shortcuts: readonly Shortcut[] = [
  { key: '/', does: 'Go to search', optional: true },
  { key: 'Escape', does: 'Close the drawer or dialog', optional: false },
  { key: '?', does: 'Open this list', optional: true },
];

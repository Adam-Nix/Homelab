import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';

export interface AppPickerProps {
  /** Apps already in the rack, shown as such rather than hidden. */
  ownAppIds: string[];
  /**
   * Called with what to send and how to show it. For an app typed in by hand,
   * `app.id` is made up here and only stands in until the service gives a real one.
   */
  onPick: (input: AddItem, app: AppRef) => void;
  busy?: boolean;
}

/** Searches the catalogue, with a way to type in what is missing. Load it with `lazy()`. */
export default function AppPicker(_: AppPickerProps) {
  return null;
}

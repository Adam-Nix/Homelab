import type { AppRef } from '~/api/contract/catalogue';

export interface ComposeImportProps {
  ownAppIds: string[];
  /** Called with the apps the person ticked, top first. Nothing else ever leaves this component. */
  onConfirm: (apps: AppRef[]) => void;
  busy?: boolean;
  /** Text handed over by the system share sheet, to start with. */
  initialText?: string;
}

/** Turns a pasted compose file into a list of apps to confirm. Load it with `lazy()`. */
export default function ComposeImport(_: ComposeImportProps) {
  return null;
}

import { useState } from 'react';
import { useToasts } from '~/components/Toasts';
import type { EditOutcome, MyRackState, RackEdit } from '~/offline/rack-edit';

/** Sends one change, saying so when the service refuses it. Resolves to null when it failed. */
export function useEdit(state: MyRackState) {
  const { say } = useToasts();
  const [running, setRunning] = useState(0);

  const run = async (edit: RackEdit, failed: string): Promise<EditOutcome | null> => {
    setRunning((count) => count + 1);
    try {
      return await state.edit(edit);
    } catch {
      say(failed);
      return null;
    } finally {
      setRunning((count) => count - 1);
    }
  };

  return { run, busy: running > 0 };
}

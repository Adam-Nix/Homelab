import { useCallback, useEffect, useRef, useState } from 'react';
import { Bone } from '~/components/Skeleton';
import type { MyRackState } from '~/offline/rack-edit';
import { ImportPage } from './ImportPage';
import { takeSharedText } from './shared-text';

/** The import screen, opened from the system share sheet with its text filled in. */
export function SharePage({ state }: { state: MyRackState }) {
  const [shared, setShared] = useState<{ text: string | null | undefined }>();
  // Once the field holds the text, this page lets go of it.
  const taken = useCallback(() => setShared({ text: undefined }), []);
  const asked = useRef(false);
  useEffect(() => {
    // The text is handed over once, so it must only be asked for once.
    if (asked.current) return;
    asked.current = true;
    void takeSharedText()
      .catch(() => null)
      .then((text) => setShared({ text }));
  }, []);
  return shared ? (
    <ImportPage state={state} sharedText={shared.text} onSharedTextTaken={taken} />
  ) : (
    <Bone size="title" length="half" />
  );
}

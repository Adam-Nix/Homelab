import { type ReactNode, createContext, use, useCallback, useMemo, useState } from 'react';
import { type Preferences, defaultPreferences, preferenceAttributes, savePreferences } from './preferences';

interface PreferencesApi {
  preferences: Preferences;
  change: (next: Partial<Preferences>) => void;
}

const PreferencesContext = createContext<PreferencesApi>({
  preferences: defaultPreferences,
  change: () => undefined,
});
export const usePreferences = () => use(PreferencesContext);

export function PreferencesProvider({ initial, children }: { initial: Preferences; children: ReactNode }) {
  const [preferences, setPreferences] = useState(initial);
  const change = useCallback(
    (next: Partial<Preferences>) => {
      const merged = { ...preferences, ...next };
      setPreferences(merged);
      savePreferences(merged);
      for (const [name, value] of Object.entries(preferenceAttributes(merged))) {
        if (value) document.documentElement.setAttribute(name, value);
        else document.documentElement.removeAttribute(name);
      }
    },
    [preferences],
  );
  const api = useMemo(() => ({ preferences, change }), [preferences, change]);
  return <PreferencesContext value={api}>{children}</PreferencesContext>;
}

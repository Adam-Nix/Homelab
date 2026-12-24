import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { usePreferences } from '~/app/PreferencesProvider';

const typing = 'input, textarea, select, [contenteditable], [role="combobox"]';

/** The single-key shortcuts. Mount once, inside the router and the preferences. */
export function useShortcuts() {
  const navigate = useNavigate();
  const { preferences } = usePreferences();
  const on = preferences.shortcuts === 'on';

  useEffect(() => {
    if (!on) return;
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest(typing)) return;
      // A dialog holds the page still until it is closed.
      if (document.querySelector('dialog[open]')) return;
      if (event.key === '/') {
        event.preventDefault();
        const search = document.querySelector<HTMLElement>('main input[type="search"]');
        if (search) search.focus();
        else void navigate('/explore');
      } else if (event.key === '?') {
        event.preventDefault();
        void navigate('/help#shortcuts');
      }
    };
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, [on, navigate]);
}

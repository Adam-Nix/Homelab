import { defaultPreferences, preferenceAttributes, readPreferences, savePreferences } from './preferences';

it('starts from the system’s own settings', () => {
  expect(readPreferences(null)).toEqual(defaultPreferences);
  expect(defaultPreferences).toMatchObject({ theme: 'system', contrast: 'system', motion: 'system' });
});

it('reads its own cookie among others', () => {
  const read = readPreferences('a=1; prefs=theme=dark.text=larger; b=2');
  expect(read).toMatchObject({ theme: 'dark', text: 'larger', spacing: 'standard' });
});

it('ignores values it does not know, and cookies that only look similar', () => {
  expect(readPreferences('prefs=theme=pink.junk')).toEqual(defaultPreferences);
  expect(readPreferences('otherprefs=theme=dark')).toEqual(defaultPreferences);
});

it('saves only what differs, and reads it back', () => {
  savePreferences({ ...defaultPreferences, theme: 'dark', links: 'underlined' });
  expect(document.cookie).toBe('prefs=theme=dark.links=underlined');
  expect(readPreferences(document.cookie)).toMatchObject({ theme: 'dark', links: 'underlined' });
  savePreferences(defaultPreferences);
  expect(readPreferences(document.cookie)).toEqual(defaultPreferences);
});

it('marks the page only where a choice was made', () => {
  const quiet = preferenceAttributes(defaultPreferences);
  expect(Object.values(quiet).filter(Boolean)).toEqual([]);
  // "standard" contrast has to show, to overrule a system that asks for more.
  expect(preferenceAttributes({ ...defaultPreferences, contrast: 'standard' })['data-contrast']).toBe(
    'standard',
  );
});

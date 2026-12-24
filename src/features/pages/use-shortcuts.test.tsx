import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PreferencesProvider } from '~/app/PreferencesProvider';
import { defaultPreferences, type Preferences } from '~/app/preferences';
import { useShortcuts } from './use-shortcuts';

function Page() {
  useShortcuts();
  return (
    <main>
      <input aria-label="Name" />
      <p>start</p>
    </main>
  );
}

function open(shortcuts: Preferences['shortcuts']) {
  const Stub = createRoutesStub([
    { path: '/', Component: Page },
    { path: '/explore', Component: () => <p>explore page</p> },
    { path: '/help', Component: () => <p>help page</p> },
  ]);
  render(
    <PreferencesProvider initial={{ ...defaultPreferences, shortcuts }}>
      <Stub />
    </PreferencesProvider>,
  );
  return userEvent.setup();
}

describe('shortcuts', () => {
  it('opens the list with ?', async () => {
    const user = open('on');
    await user.keyboard('?');
    expect(await screen.findByText('help page')).toBeInTheDocument();
  });

  it('leaves typing alone', async () => {
    const user = open('on');
    await user.type(screen.getByRole('textbox'), '/?');
    expect(screen.getByRole('textbox')).toHaveValue('/?');
  });

  it('does nothing when turned off', async () => {
    const user = open('off');
    await user.keyboard('/');
    expect(screen.getByText('start')).toBeInTheDocument();
  });
});

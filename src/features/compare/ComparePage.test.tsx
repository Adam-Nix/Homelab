import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ChangeSides } from './ChangeSides';
import { readHandle } from './handles';
import { messages } from './messages';

vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve({}) }));

function open() {
  const router = createMemoryRouter([{ path: '*', element: <ChangeSides a="ada" b="mara" /> }]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('compare', () => {
  it('reads handles the way people type them', () => {
    expect(readHandle(' @Mara ')).toBe('mara');
    expect(readHandle('no spaces here')).toBeNull();
  });

  it('counts apps in common in words', () => {
    expect(messages.summary(0)).toBe('No apps in common yet.');
    expect(messages.summary(1)).toBe('1 app in common.');
    expect(messages.summary(8)).toBe('8 apps in common.');
  });

  it('goes to the new pair', async () => {
    const router = open();
    const second = screen.getByRole('textbox', { name: 'Second handle' });
    await userEvent.clear(second);
    await userEvent.type(second, '@Bo');
    await userEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(router.state.location.pathname).toBe('/compare/ada/bo');
  });
});

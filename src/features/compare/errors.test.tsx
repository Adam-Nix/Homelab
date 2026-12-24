import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/api/errors';
import { ErrorBoundary } from '~/routes/compare';
import { ChangeSides } from './ChangeSides';

vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve({}) }));
vi.mock('~/app/route-data.server', () => ({ loadOnServer: vi.fn() }));
vi.mock('~/env.server', () => ({ env: {} }));

function open(element: ReactNode, error?: Error) {
  function Broken(): never {
    throw error;
  }
  const router = createMemoryRouter(
    [{ path: '/compare/:a/:b', element: error ? <Broken /> : element, errorElement: <ErrorBoundary /> }],
    { initialEntries: ['/compare/ada/nobody'] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('compare when something is wrong', () => {
  it('keeps the form when "not there" arrives late from the query', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    open(null, new ApiError({ type: 'about:blank', title: 'Not found', status: 404 }));
    expect(screen.getByRole('textbox', { name: 'Second handle' })).toHaveValue('nobody');
  });

  it('writes the field error itself, with the browser bubble off', async () => {
    open(<ChangeSides a="ada" b="" />);
    const second = screen.getByRole('textbox', { name: 'Second handle' });
    expect(second.closest('form')).toHaveAttribute('novalidate');
    await userEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(second).toHaveAccessibleDescription('Use 2 to 30 letters, numbers or hyphens.');
    expect(second).toHaveFocus();
  });
});

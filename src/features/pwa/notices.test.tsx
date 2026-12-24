import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { SavedPageNotice } from './SavedPageNotice';
import { UpdateNotice } from './UpdateNotice';
import { applyUpdate } from './registration';
import { hasUnsavedTyping, watchTyping } from './typing';

const site = { renderedAt: '' };
vi.mock('~/app/site', () => ({ useSite: () => site }));
vi.mock('./registration', () => ({ applyUpdate: vi.fn(), useUpdateReady: () => true }));

const inRouter = () =>
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <SavedPageNotice /> }])} />);

describe('saved page notice', () => {
  afterEach(() => vi.restoreAllMocks());

  it('says nothing about a page fresh from the server', () => {
    site.renderedAt = new Date(performance.timeOrigin - 2000).toISOString();
    inRouter();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says when an older page was saved', () => {
    site.renderedAt = new Date(performance.timeOrigin - 3_600_000).toISOString();
    inRouter();
    expect(screen.getByRole('status')).toHaveTextContent('page saved on this device on');
  });

  it('says so when the connection goes', () => {
    site.renderedAt = new Date(performance.timeOrigin).toISOString();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    inRouter();
    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('status')).toHaveTextContent('You’re offline');
  });
});

describe('update notice', () => {
  it('warns before losing typing, and reloads only when told to', async () => {
    const stop = watchTyping();
    render(
      <main>
        <textarea aria-label="Note" />
        <UpdateNotice />
      </main>,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'half a thought');
    expect(hasUnsavedTyping()).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Reload now' }));
    expect(applyUpdate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Reload and lose it' }));
    expect(applyUpdate).toHaveBeenCalledOnce();
    stop();
  });

  it('can be put off', async () => {
    render(<UpdateNotice />);
    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByText('A new version is ready.')).toBeNull();
  });
});

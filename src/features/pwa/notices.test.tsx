import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { SavedPageNotice } from './SavedPageNotice';
import { UpdateNotice } from './UpdateNotice';
import { applyUpdate } from './registration';
import { hasUnsavedTyping, watchTyping } from './typing';

const site = { renderedAt: '' };
vi.mock('~/app/site', () => ({ useSite: () => site }));
vi.mock('~/app/PreferencesProvider', () => ({
  usePreferences: () => ({ preferences: { text: 'standard' } }),
}));
vi.mock('./registration', () => ({ applyUpdate: vi.fn(), useUpdateReady: () => true }));

const inRouter = () =>
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <SavedPageNotice /> }])} />);

describe('saved page notice', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps an empty region ready, and fills it when the connection goes', () => {
    site.renderedAt = new Date().toISOString();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    inRouter();
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(region).toHaveTextContent('You’re offline');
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

  it('can be put off, and gives focus back to where it was', async () => {
    render(
      <main>
        <button type="button">Somewhere</button>
        <UpdateNotice />
      </main>,
    );
    const from = screen.getByRole('button', { name: 'Somewhere' });
    from.focus();
    screen.getByRole('button', { name: 'Later' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByText('A new version is ready.')).toBeNull();
    expect(from).toHaveFocus();
  });
});

describe('unsaved typing', () => {
  it('is kept when something else saves, and dropped when the field is emptied', async () => {
    const stop = watchTyping();
    render(
      <form onSubmit={(event) => event.preventDefault()}>
        <input type="text" aria-label="Name" />
        <button type="submit">Save</button>
      </form>,
    );
    const field = screen.getByRole('textbox', { name: 'Name' });
    await userEvent.type(field, 'Ada');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    // That save failed. Another request then worked.
    window.dispatchEvent(new Event('app:saved'));
    expect(hasUnsavedTyping()).toBe(true);
    await userEvent.clear(field);
    expect(hasUnsavedTyping()).toBe(false);
    stop();
  });
});

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Link, Outlet, createMemoryRouter, RouterProvider, useNavigate } from 'react-router';
import { Dialog } from './Dialog';
import { ToastPages, ToastProvider, useToasts } from './Toasts';

function Page({ undo, inDialog = false }: { undo?: () => void; inDialog?: boolean }) {
  const { say } = useToasts();
  const buttons = (
    <>
      <button onClick={() => say('Saved', { undo })}>Save</button>
      <button onClick={() => say('Removed')}>Remove</button>
    </>
  );
  return (
    <main tabIndex={-1}>
      {inDialog ? (
        <Dialog title="Sheet" onClose={() => undefined}>
          {buttons}
        </Dialog>
      ) : (
        buttons
      )}
    </main>
  );
}

const show = (props: Parameters<typeof Page>[0] = {}) =>
  render(
    <ToastProvider>
      <Page {...props} />
    </ToastProvider>,
  );

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

// The box is fetched with the first message. Here it is not the fetching that is tested.
beforeAll(() => import('./ToastMessage'));

it('says one thing at a time in a polite live region', async () => {
  show();
  await press('Save');
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
  await press('Remove');
  expect(screen.getByRole('status')).toHaveTextContent('Removed');
  expect(screen.queryByText('Saved')).not.toBeInTheDocument();
});

it('offers undo only when there is something to reverse', async () => {
  show();
  await press('Remove');
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
});

it('undoes, goes away, and puts focus back where it was', async () => {
  const undo = vi.fn();
  show({ undo });
  await press('Save');
  screen.getByRole('button', { name: 'Remove' }).focus();
  screen.getByRole('button', { name: 'Undo' }).focus();
  await userEvent.keyboard('{Enter}');
  expect(undo).toHaveBeenCalledOnce();
  expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
});

it('stays until closed, however long that takes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  show();
  await press('Save');
  await vi.advanceTimersByTimeAsync(600_000);
  expect(screen.getByText('Saved')).toBeInTheDocument();
  vi.useRealTimers();
  await press('Close message');
  expect(screen.queryByText('Saved')).not.toBeInTheDocument();
});

it('moves into an open dialog, where it can be reached', async () => {
  show({ inDialog: true, undo: vi.fn() });
  await press('Save');
  const dialog = screen.getByRole('dialog', { name: 'Sheet' });
  expect(dialog).toContainElement(screen.getByRole('button', { name: 'Undo' }));
});

it('is the next thing Tab reaches while it offers undo, and Tab leads back', async () => {
  show({ undo: vi.fn() });
  await press('Save');
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Close message' })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  // Once visited, Tab goes its usual way.
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
});

it('leads back with Shift and Tab too', async () => {
  show({ undo: vi.fn() });
  await press('Save');
  await userEvent.tab();
  await userEvent.tab({ shift: true });
  expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
});

it('leaves Tab alone when there is nothing to undo, or once someone types', async () => {
  show({ undo: vi.fn() });
  await press('Remove');
  screen.getByRole('button', { name: 'Save' }).focus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
  await press('Save');
  fireEvent.input(screen.getByRole('button', { name: 'Save' }));
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
});

function Sheets() {
  const { say } = useToasts();
  const [open, setOpen] = useState(false);
  return (
    <main tabIndex={-1}>
      <button onClick={() => say('Saved')}>Save</button>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && (
        <Dialog title="Sheet" onClose={() => setOpen(false)}>
          <button onClick={() => say('Noted')}>Note</button>
          <button
            onClick={() => {
              say('Taken out');
              setOpen(false);
            }}
          >
            Take out
          </button>
        </Dialog>
      )}
    </main>
  );
}

const showSheets = () =>
  render(
    <ToastProvider>
      <Sheets />
    </ToastProvider>,
  );

/** What a screen reader would be told: the text inside any live region. */
const heard = () =>
  screen
    .getAllByRole('status')
    .map((region) => region.textContent)
    .join('');

it('is not read out again when a dialog opens and closes', async () => {
  showSheets();
  await press('Save');
  expect(heard()).toContain('Saved');
  await press('Open');
  expect(screen.getByRole('dialog')).toHaveTextContent('Saved');
  expect(heard()).not.toContain('Saved');
  await press('Close');
  expect(screen.getByText('Saved')).toBeInTheDocument();
  expect(heard()).not.toContain('Saved');
});

it('is read from inside a dialog when raised there, and only there', async () => {
  showSheets();
  await press('Open');
  await press('Note');
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByRole('status')).toHaveTextContent('Noted');
  await press('Close');
  expect(screen.getByText('Noted')).toBeInTheDocument();
  expect(heard()).not.toContain('Noted');
});

it('is read on the page when the dialog closes as it is raised', async () => {
  showSheets();
  await press('Open');
  await press('Take out');
  expect(heard()).toContain('Taken out');
});

it('keeps count of the visit when a dialog opens and closes', async () => {
  function Screen() {
    const { say } = useToasts();
    const [open, setOpen] = useState(false);
    return (
      <main tabIndex={-1}>
        <button onClick={() => say('Removed', { undo: vi.fn() })}>Remove</button>
        <button onClick={() => setOpen(true)}>Open</button>
        {open && (
          <Dialog title="Sheet" onClose={() => setOpen(false)}>
            <button>Inside</button>
          </Dialog>
        )}
      </main>
    );
  }
  render(
    <ToastProvider>
      <Screen />
    </ToastProvider>,
  );
  await press('Remove');
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
  // Opened and closed from the keyboard, so that only the visit can have disarmed it.
  screen.getByRole('button', { name: 'Open' }).focus();
  await userEvent.keyboard('{Enter}');
  screen.getByRole('button', { name: 'Close' }).focus();
  await userEvent.keyboard('{Enter}');
  screen.getByRole('button', { name: 'Remove' }).focus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
});

it('is left where it is once something else has been pressed', async () => {
  show({ undo: vi.fn() });
  await press('Save');
  await userEvent.click(screen.getByRole('main'));
  screen.getByRole('button', { name: 'Save' }).focus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
});

it('takes one press of Tab from nowhere, and does not try to go back there', async () => {
  show({ undo: vi.fn() });
  await press('Save');
  (document.activeElement as HTMLElement).blur();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
  await userEvent.tab();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Close message' })).not.toHaveFocus();
});

function First() {
  const { say } = useToasts();
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => say('Followed', { undo: vi.fn() })}>Follow</button>
      <button
        onClick={() => {
          say('Imported');
          void navigate('/next');
        }}
      >
        Say and go
      </button>
      <button
        onClick={() => {
          void Promise.resolve(navigate('/next')).then(() => say('Imported'));
        }}
      >
        Go and say
      </button>
      <button
        onClick={() => {
          setTimeout(() => {
            say('Imported');
            void navigate('/next');
          }, 10);
        }}
      >
        Later
      </button>
      <Link to="/next">Elsewhere</Link>
      <Link to="?sort=new#top">Sort</Link>
    </>
  );
}

function paged() {
  const layout = (
    <ToastProvider>
      <ToastPages />
      <main tabIndex={-1}>
        <Outlet />
      </main>
    </ToastProvider>
  );
  const router = createMemoryRouter(
    [
      {
        element: layout,
        children: [
          { path: '/', element: <First /> },
          { path: '/next', element: <Link to="/">Home</Link> },
        ],
      },
    ],
    { initialEntries: ['/next', '/'], initialIndex: 1 },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const follow = (name: string) => userEvent.click(screen.getByRole('link', { name }));

it('does not follow the person to another page', async () => {
  paged();
  await press('Follow');
  await follow('Elsewhere');
  expect(screen.queryByText('Followed')).not.toBeInTheDocument();
});

it('goes when the person goes back', async () => {
  const router = paged();
  await press('Follow');
  await act(() => router.navigate(-1));
  expect(screen.queryByText('Followed')).not.toBeInTheDocument();
});

it('stays when only the search and the hash change', async () => {
  paged();
  await press('Follow');
  await follow('Sort');
  expect(screen.getByText('Followed')).toBeInTheDocument();
});

it.each(['Say and go', 'Go and say', 'Later'])('stays when the same action moves on: %s', async (name) => {
  paged();
  await press(name);
  await screen.findByRole('link', { name: 'Home' });
  expect(await screen.findByText('Imported')).toBeInTheDocument();
  // The next move is the person’s own.
  await follow('Home');
  expect(screen.queryByText('Imported')).not.toBeInTheDocument();
});

it('leaves room for itself, and gives it back', async () => {
  show();
  await press('Remove');
  expect(document.documentElement).toHaveAttribute('data-message');
  await press('Close message');
  expect(document.documentElement).not.toHaveAttribute('data-message');
});

it('says what its undo says', async () => {
  function Screen() {
    const { say } = useToasts();
    return <button onClick={() => say('Removed', { undo: () => say('Put back') })}>Remove</button>;
  }
  render(
    <ToastProvider>
      <Screen />
    </ToastProvider>,
  );
  await press('Remove');
  await press('Undo');
  expect(await screen.findByText('Put back')).toBeInTheDocument();
});

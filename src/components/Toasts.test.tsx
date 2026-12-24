import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Dialog } from './Dialog';
import { ToastProvider, useToasts } from './Toasts';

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

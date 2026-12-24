import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

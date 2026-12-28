import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog } from './Dialog';

const show = () => {
  const onClose = vi.fn();
  const view = render(
    <Dialog title="Share this homelab" onClose={onClose}>
      <p>Inside</p>
    </Dialog>,
  );
  return {
    onClose,
    view,
    dialog: screen.getByRole<HTMLDialogElement>('dialog', { name: 'Share this homelab' }),
  };
};

it('is named by its title and opens as a modal', () => {
  const modal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
  show();
  expect(modal).toHaveBeenCalledOnce();
  expect(screen.getByRole('heading', { name: 'Share this homelab' })).toBeInTheDocument();
});

it('asks to close from its button, Escape and the backdrop, and not from inside', async () => {
  const { onClose, dialog } = show();
  await userEvent.click(screen.getByText('Inside'));
  expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  // Escape reaches a native dialog as `cancel`, which jsdom does not raise itself.
  const cancel = new Event('cancel', { cancelable: true });
  fireEvent(dialog, cancel);
  expect(cancel.defaultPrevented).toBe(true);
  await userEvent.click(dialog);
  expect(onClose).toHaveBeenCalledTimes(3);
});

it('is closed while still on the page, so the browser can give focus back', () => {
  const connected: boolean[] = [];
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
    connected.push(this.isConnected);
  });
  show().view.unmount();
  expect(connected).toEqual([true]);
});

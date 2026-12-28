import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, problemTypes } from '~/api/errors';
import { PublicCaution } from './PublicCaution';
import { SaveAnyway } from './PrivacyNotice';
import { usePrivacyCheck } from './use-privacy-check';

function Form({ send }: { send: (accept: true | undefined, to: string) => unknown }) {
  const [text, setText] = useState('');
  const privacy = usePrivacyCheck(text);
  const [to, setTo] = useState('here');
  const sendNow = (accept: true | undefined) => send(accept, to);
  return (
    <form>
      <select aria-label="To" value={to} onChange={(event) => setTo(event.target.value)}>
        <option>here</option>
        <option>there</option>
      </select>
      <input
        aria-label="Note"
        aria-invalid={privacy.error ? true : undefined}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p>{privacy.hint}</p>
      <p>{privacy.error}</p>
      <button type="button" onClick={() => void privacy.save(sendNow)}>
        Save
      </button>
      <SaveAnyway privacy={privacy} send={sendNow} />
    </form>
  );
}

async function save(text: string, send = vi.fn()) {
  const user = userEvent.setup();
  render(<Form send={send} />);
  await user.type(screen.getByRole('textbox'), text);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  return { user, send };
}

const problem = (type: string) => new ApiError({ type, title: 'no', status: 422 });

describe('usePrivacyCheck', () => {
  it('sends plain text at once', async () => {
    const { send } = await save('Works well');
    expect(send).toHaveBeenCalledWith(undefined, 'here');
  });

  it('holds an address until someone chooses to save anyway', async () => {
    const { user, send } = await save('on 192.168.1.9');
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText(/Not saved yet.*a network address/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(send).toHaveBeenCalledWith(true, 'here');
  });

  it('saves anyway what is on screen now, and leaves focus in the field', async () => {
    const { user, send } = await save('on 192.168.1.9');
    await user.selectOptions(screen.getByRole('combobox', { name: 'To' }), 'there');
    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(send).toHaveBeenCalledExactlyOnceWith(true, 'there');
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveFocus();
  });

  it('never offers to save a password', async () => {
    const { send } = await save('password=hunter22');
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText(/can’t be saved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save anyway' })).not.toBeInTheDocument();
  });

  it('handles the service seeing something this device did not', async () => {
    const send = vi.fn().mockRejectedValueOnce(problem(problemTypes.looksPrivate));
    const { user } = await save('fine', send);
    await user.click(await screen.findByRole('button', { name: 'Save anyway' }));
    expect(send).toHaveBeenLastCalledWith(true, 'here');
  });

  it('refuses when the service sees a secret', async () => {
    await save('fine', vi.fn().mockRejectedValue(problem(problemTypes.looksSecret)));
    expect(await screen.findByText(/can’t be saved/)).toBeInTheDocument();
  });
});

describe('PublicCaution', () => {
  const apps = [
    { name: 'Vaultwarden', caution: 'password-manager' } as const,
    { name: 'Jellyfin', caution: null },
  ];

  it('speaks up only for a caution app in a public rack', () => {
    const { rerender } = render(<PublicCaution apps={apps} visibility="link" onLinkOnly={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<PublicCaution apps={apps} visibility="public" onLinkOnly={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Make my homelab link-only' })).toBeInTheDocument();
  });

  it('moves focus to the confirmation once the rack is link-only', async () => {
    const user = userEvent.setup();
    const onLinkOnly = vi.fn();
    const { rerender } = render(<PublicCaution apps={apps} visibility="public" onLinkOnly={onLinkOnly} />);
    await user.click(screen.getByRole('button', { name: 'Make my homelab link-only' }));
    expect(onLinkOnly).toHaveBeenCalled();
    rerender(<PublicCaution apps={apps} visibility="link" onLinkOnly={onLinkOnly} />);
    expect(screen.getByText(/now only for people with your private link/)).toHaveFocus();
  });

  it('names the apps it means, in a region that was there before the words', () => {
    const { container, rerender } = render(
      <PublicCaution apps={apps} visibility="private" onLinkOnly={vi.fn()} />,
    );
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).toBeEmptyDOMElement();
    rerender(<PublicCaution apps={apps} visibility="public" onLinkOnly={vi.fn()} />);
    expect(container.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region).toHaveTextContent(/^Vaultwarden: Your homelab is public/);
    expect(region).not.toHaveTextContent('Jellyfin');
  });
});

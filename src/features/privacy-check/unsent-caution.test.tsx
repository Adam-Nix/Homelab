/** The note’s words while the change it asked for has not reached the service. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { PublicCaution } from './PublicCaution';
import { useUnsentVisibility } from './use-unsent-visibility';

vi.mock('./use-unsent-visibility', () => ({ useUnsentVisibility: vi.fn(() => null) }));

const apps = [{ name: 'Vaultwarden', caution: 'password-manager' } as const];
const note = (visibility: 'public' | 'link') => (
  <MemoryRouter>
    <PublicCaution apps={apps} visibility={visibility} onLinkOnly={vi.fn()} />
  </MemoryRouter>
);

it('says the rack is still public until the change is sent, and only then that it is done', async () => {
  const user = userEvent.setup();
  const { rerender } = render(note('public'));
  await user.click(screen.getByRole('button', { name: 'Make my homelab link-only' }));
  vi.mocked(useUnsentVisibility).mockReturnValue({
    told: false,
    was: 'public',
    conflict: false,
    signInNeeded: false,
    kept: true,
  });
  rerender(note('link'));
  // On its way: neither done nor waiting yet.
  expect(screen.queryByText(/stays public|now only for people/)).toBeNull();
  vi.mocked(useUnsentVisibility).mockReturnValue({
    told: true,
    was: 'public',
    conflict: false,
    signInNeeded: true,
    kept: false,
  });
  rerender(note('link'));
  const said = screen.getByText(/Your homelab stays public until it is/);
  expect(said).toHaveTextContent('Keep this page open until then.');
  expect(said).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
  expect(screen.queryByText(/now only for people/)).toBeNull();

  vi.mocked(useUnsentVisibility).mockReturnValue(null);
  rerender(note('link'));
  expect(screen.getByText(/now only for people/)).toBe(said);
  expect(said).toHaveFocus();
});

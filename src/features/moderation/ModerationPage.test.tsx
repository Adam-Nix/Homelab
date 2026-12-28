import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Report } from '~/api/contract/account';
import { ApiError } from '~/api/errors';
import { answer, renderScreen, someone } from '../../../tests/support/signed-in-screen';
import { ModerationPage } from './ModerationPage';

const api = vi.hoisted(() => ({ listReports: vi.fn(), decideReport: vi.fn() }));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(api) }));

const report = (name: string): Report => ({
  id: `rep_${name}`,
  about: someone(name),
  appName: 'Immich',
  text: `Note by ${name}`,
  reason: 'spam',
  detail: '',
  reportedAt: '2026-12-20T10:00:00.000Z',
  status: 'open',
});

beforeEach(() => {
  vi.resetAllMocks();
  api.listReports.mockResolvedValue(answer({ items: [report('Mara'), report('Tomek')], nextCursor: null }));
  api.decideReport.mockImplementation(({ params }: { params: { id: string } }) =>
    Promise.resolve(answer({ ...report(params.id.slice(4)), status: 'actioned' })),
  );
});

const card = async (name: string) => {
  const heading = await screen.findByRole('heading', { name: `Report about ${name}` });
  const item = heading.closest('li');
  if (!item) throw new Error('No card');
  return within(item);
};

describe('review queue', () => {
  it('shows the text and drops a decided report, moving focus to the next', async () => {
    renderScreen(<ModerationPage />);
    const mara = await card('Mara');
    expect(mara.getByText('Note by Mara')).toBeVisible();
    await userEvent.click(mara.getByRole('button', { name: 'Dismiss' }));
    expect(await screen.findByText('Report about Mara dismissed')).toBeVisible();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Report about Tomek' })).toHaveFocus());
    expect(screen.queryByRole('heading', { name: 'Report about Mara' })).toBeNull();
  });

  it('asks before hiding a rack, and only then', async () => {
    renderScreen(<ModerationPage />);
    const mara = await card('Mara');
    await userEvent.click(mara.getByRole('button', { name: 'Hide the homelab' }));
    expect(api.decideReport).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole('dialog', { name: 'Hide what Mara runs?' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Hide the homelab' }));
    expect(api.decideReport).toHaveBeenCalledWith({
      params: { id: 'rep_Mara' },
      body: { action: 'hide-rack' },
    });
  });

  it('says when the queue is empty', async () => {
    api.listReports.mockResolvedValue(answer({ items: [], nextCursor: null }));
    renderScreen(<ModerationPage />);
    expect(await screen.findByRole('heading', { name: 'Nothing to review' })).toBeVisible();
  });

  it('keeps the rest of the queue within reach after a decision', async () => {
    const page = (names: string[], nextCursor: string | null) =>
      answer({ items: names.map(report), nextCursor });
    api.listReports.mockReset();
    api.listReports
      .mockResolvedValueOnce(page(['Mara'], 'one'))
      // The queue fetched again: Tomek has moved up into the first page.
      .mockResolvedValueOnce(page(['Tomek'], 'two'))
      .mockResolvedValueOnce(page(['Jules'], null));
    renderScreen(<ModerationPage />);
    await userEvent.click((await card('Mara')).getByRole('button', { name: 'Dismiss' }));
    expect(await screen.findByRole('heading', { name: 'Report about Tomek' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Nothing to review' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('heading', { name: 'Report about Jules' })).toBeVisible();
    expect(api.listReports).toHaveBeenLastCalledWith({ query: { cursor: 'two' } }, expect.anything());
  });

  it('moves on when someone else has already decided', async () => {
    const problem = { type: '/problems/taken', title: 'Already decided.', status: 409 };
    api.decideReport.mockRejectedValue(new ApiError(problem));
    renderScreen(<ModerationPage />);
    await userEvent.click((await card('Mara')).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Report about Tomek' })).toHaveFocus());
  });

  it('leaves focus alone when a slow decision ends', async () => {
    let finish: (value: unknown) => void = () => undefined;
    api.decideReport.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderScreen(<ModerationPage />);
    await userEvent.click((await card('Mara')).getByRole('button', { name: 'Dismiss' }));
    const elsewhere = (await card('Tomek')).getByRole('button', { name: 'Clear the text' });
    elsewhere.focus();
    finish(answer({ ...report('Mara'), status: 'dismissed' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Report about Mara' })).toBeNull());
    expect(elsewhere).toHaveFocus();
  });

  it('offers no clearing when the app has left the rack', async () => {
    api.listReports.mockResolvedValue(
      answer({ items: [{ ...report('Mara'), text: null }], nextCursor: null }),
    );
    renderScreen(<ModerationPage />);
    const mara = await card('Mara');
    expect(
      mara.getByText('Nothing to show: the app has left the homelab since, or the homelab is private now.'),
    ).toBeVisible();
    expect(mara.queryByRole('button', { name: 'Clear the text' })).toBeNull();
    expect(mara.getByRole('button', { name: 'Dismiss' })).toBeVisible();
    expect(mara.getByRole('button', { name: 'Hide the homelab' })).toBeVisible();
    expect(mara.getByRole('link', { name: 'What Mara runs, if it can still be opened' })).toBeVisible();
  });

  it('blocks every action on a card while its decision is pending, and only there', async () => {
    api.decideReport.mockReturnValue(new Promise(() => undefined));
    renderScreen(<ModerationPage />);
    const mara = await card('Mara');
    await userEvent.click(mara.getByRole('button', { name: 'Dismiss' }));
    for (const name of ['Dismiss', 'Clear the text', 'Hide the homelab']) {
      expect(mara.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
    await userEvent.click(mara.getByRole('button', { name: 'Clear the text' }));
    await userEvent.click(mara.getByRole('button', { name: 'Hide the homelab' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.decideReport).toHaveBeenCalledTimes(1);
    const tomek = await card('Tomek');
    expect(tomek.getByRole('button', { name: 'Dismiss' })).not.toHaveAttribute('aria-disabled');
  });
});

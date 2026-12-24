import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InstallOffer } from './InstallOffer';
import { declinedKey, installWay, watchInstall } from './install-store';

const offer = (outcome: 'accepted' | 'dismissed') => {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(() => Promise.resolve({ outcome })),
  });
  window.dispatchEvent(event);
  return event;
};

const asIphone = () =>
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone) Safari/605.1');

describe('offering to install', () => {
  beforeAll(watchInstall);
  afterEach(() => vi.restoreAllMocks());

  it('shows nothing where the browser cannot install', () => {
    render(<InstallOffer />);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('gives the steps on an iPhone, and nothing to press but “No thanks”', () => {
    asIphone();
    render(<InstallOffer />);
    expect(screen.getByText('Choose Add to Home Screen.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to home screen' })).toBeNull();
  });

  // Last, because a "no" is remembered.
  it('uses the browser’s own prompt, and remembers a no', async () => {
    const event = offer('dismissed');
    expect(event.defaultPrevented).toBe(true);
    render(<InstallOffer />);
    await userEvent.click(screen.getByRole('button', { name: 'Add to home screen' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('status')).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('browser’s menu');
    expect(localStorage.getItem(declinedKey)).toBe('yes');
    offer('accepted');
    expect(installWay()).toBeNull();
  });
});

import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { show } from '~/features/my-rack/test-rack';
import type ComposeImport from './ComposeImport';
import type { ComposeImportProps } from './ComposeImport';
import { SharePage } from './SharePage';
import { takeSharedText } from './shared-text';

vi.mock('./shared-text', () => ({ takeSharedText: vi.fn() }));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve({}) }));
const filled = vi.hoisted(() => [] as (string | undefined)[]);
vi.mock('./ComposeImport', async (original) => {
  const { default: Real } = await original<{ default: typeof ComposeImport }>();
  return {
    default: (props: ComposeImportProps) => {
      filled.push(props.initialText);
      return <Real {...props} />;
    },
  };
});

afterEach(() => {
  filled.length = 0;
});

describe('SharePage', () => {
  it('fills the field with what was shared, then lets go of it', async () => {
    vi.mocked(takeSharedText).mockResolvedValue('services: {}');
    show((state) => <SharePage state={state} />);
    const field = await screen.findByRole('textbox', { name: 'Your Compose file' });
    await waitFor(() => expect(filled.at(-1)).toBeUndefined());
    expect(filled).toContain('services: {}');
    expect(field).toHaveValue('services: {}');
    expect(screen.queryByText(/Nothing was shared/)).not.toBeInTheDocument();
  });
});

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rack } from './test-rack';

let arrive: () => void;

beforeEach(() => {
  vi.resetModules();
  const arrived = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  vi.doMock('./Differences', async (original) => {
    await arrived;
    return original();
  });
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const choice = () => screen.queryByRole('button', { name: 'Keep this device’s' });
const differs = () => screen.queryByRole('region', { name: 'What differs' });

async function ask() {
  const { ConflictDialog } = await import('./ConflictDialog');
  const conflict = { mine: rack, theirs: { ...rack, visibility: 'private' as const }, id: 'one' };
  render(<ConflictDialog conflict={conflict} onResolve={vi.fn()} onClose={vi.fn()} />);
  await wait(1000);
}

it('offers no choice that what differs could still push away from under a press', async () => {
  await ask();
  expect(choice()).toBeNull();
  expect(screen.getByRole('button', { name: 'Close' })).toBeVisible();
  arrive();
  vi.useRealTimers();
  expect(await screen.findByRole('button', { name: 'Keep this device’s' })).toBeVisible();
  expect(differs()).toBeVisible();
});

it('offers the choice without it after three seconds, and then leaves it out', async () => {
  await ask();
  await wait(2500);
  expect(choice()).toBeVisible();
  expect(differs()).toBeNull();
  const before = choice();
  arrive();
  vi.useRealTimers();
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(differs()).toBeNull();
  expect(choice()).toBe(before);
});

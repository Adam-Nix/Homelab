import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDrag } from './use-drag';

const onDrop = vi.fn();
const lifted = vi.fn<(keyframes: unknown) => void>();

function List() {
  const drag = useDrag(onDrop);
  return (
    <ol>
      {[0, 1, 2].map((index) => (
        <li key={index} data-index={index} data-drag={drag.state(index)}>
          <span data-testid={`grip-${index}`} {...drag.handle(index)} />
        </li>
      ))}
    </ol>
  );
}

let frames: FrameRequestCallback[] = [];

function start() {
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => frames.push(next));
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  vi.stubGlobal('innerHeight', 600);
  HTMLElement.prototype.setPointerCapture = () => undefined;
  HTMLElement.prototype.animate = (keyframes) => {
    lifted(keyframes);
    return { cancel: () => undefined } as Animation;
  };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return DOMRect.fromRect({ y: 200 + Number(this.dataset.index ?? 0) * 58, height: 58 });
  });
  render(<List />);
  return screen.getByTestId('grip-0');
}

const frame = () => act(() => frames.splice(0).forEach((next) => next(0)));

afterEach(() => {
  frames = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
});

describe('useDrag', () => {
  it('lets the lifted row follow the pointer, and drops it where it was let go', () => {
    const grip = start();
    fireEvent.pointerDown(grip, { button: 0, clientY: 220 });
    fireEvent.pointerMove(grip, { clientY: 340 });
    expect(lifted).toHaveBeenLastCalledWith([{ translate: '0 120px' }]);
    fireEvent.pointerUp(grip);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(0, 2);
  });

  it('keeps scrolling while the pointer is held near the bottom edge', () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const grip = start();
    fireEvent.pointerDown(grip, { button: 0, clientY: 220 });
    fireEvent.pointerMove(grip, { clientY: 590 });
    frame();
    frame();
    expect(scrollBy).toHaveBeenCalledTimes(2);
    expect(scrollBy.mock.calls[0]?.[1]).toBeGreaterThan(0);
    fireEvent.keyDown(window, { key: 'Escape' });
    frame();
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });
});

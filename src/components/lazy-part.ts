import { type ComponentType, lazy } from 'react';

/**
 * A part of a page that the rest can do without. If its code is lost on the way it
 * is asked for once more, and after that the fallback stands in for it, where a
 * failed `lazy()` would replace the whole page with an error.
 */
export function lazyPart<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  fallback: ComponentType<Props>,
) {
  const again = () => new Promise((resolve) => setTimeout(resolve, 500)).then(load);
  return lazy(() =>
    load()
      .catch(again)
      .catch(() => ({ default: fallback })),
  );
}

/** Refused because too many pictures are already waiting. */
export class Busy extends Error {}

interface Limits {
  atOnce: number;
  waiting: number;
  keep: number;
}

/**
 * Drawing a picture is the one costly thing anyone can ask for without signing
 * in, so only a few run at once, the same one is never drawn twice together,
 * and the latest results are kept in memory.
 */
export function renderQueue(render: (svg: string) => Promise<Uint8Array>, limits: Limits) {
  const done = new Map<string, Uint8Array>();
  const underWay = new Map<string, Promise<Uint8Array>>();
  const queue: (() => void)[] = [];
  let running = 0;

  const turn = async () => {
    if (running < limits.atOnce) {
      running += 1;
      return;
    }
    if (queue.length >= limits.waiting) throw new Busy();
    // Whoever finishes hands over their place.
    await new Promise<void>((resolve) => queue.push(resolve));
  };
  const release = () => {
    const next = queue.shift();
    if (next) next();
    else running -= 1;
  };

  const draw = async (key: string, svg: string) => {
    await turn();
    try {
      const picture = await render(svg);
      done.set(key, picture);
      // A Map remembers insertion order, so the first key is the oldest.
      for (const oldest of done.keys()) {
        if (done.size <= limits.keep) break;
        done.delete(oldest);
      }
      return picture;
    } finally {
      release();
    }
  };

  return (key: string, svg: string) => {
    const kept = done.get(key);
    if (kept) {
      done.delete(key);
      done.set(key, kept);
      return Promise.resolve(kept);
    }
    let pending = underWay.get(key);
    if (!pending) {
      pending = draw(key, svg).finally(() => underWay.delete(key));
      underWay.set(key, pending);
    }
    return pending;
  };
}

import { useEffect, useState } from 'react';

/**
 * How many changes only this device has, kept up to date. Null until it has been
 * counted, and 'unknown' if the code that counts them could not be loaded.
 */
export function useWaiting() {
  const [count, setCount] = useState<number | 'unknown' | null>(null);
  useEffect(() => {
    const read = async () => {
      try {
        const { countWaiting } = await import('~/offline/private-data');
        setCount(await countWaiting());
      } catch {
        // A count already made still stands.
        setCount((before) => before ?? 'unknown');
      }
    };
    void read();
    // Another tab, or the sending in this one, can change it while the page is open.
    const again = setInterval(() => void read(), 1000);
    return () => clearInterval(again);
  }, []);
  return count;
}

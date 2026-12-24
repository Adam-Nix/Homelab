import type { ReactNode } from 'react';
import styles from './UnitBars.module.css';

/** The longest bar, in blocks. Bigger numbers put more racks into each block. */
const widest = 20;

export const blockSize = (basis: number, most = widest) => Math.max(1, Math.ceil(basis / most));

/** Anything at all gets a block, so a small number never looks like none. */
export const blocksFor = (count: number, size: number) =>
  count > 0 ? Math.max(1, Math.round(count / size)) : 0;

/** A bar for some of the racks never looks full, however the blocks round. */
export function barBlocks(count: number, basis: number) {
  const size = blockSize(basis);
  const total = Math.ceil(basis / size);
  const filled = blocksFor(count, size);
  return { size, total, filled: count >= basis ? total : Math.min(total - 1, filled) };
}

/** Decoration: the number is always written beside it. */
export function Blocks({ filled, total = filled }: { filled: number; total?: number }) {
  return (
    <span className={styles.blocks} aria-hidden="true">
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={styles.block} data-on={index < filled || undefined} />
      ))}
    </span>
  );
}

export interface Bar {
  key: string;
  label: ReactNode;
  count: number;
}

interface UnitBarsProps {
  bars: Bar[];
  basis: number;
  /** "12 of 34 racks". */
  describe: (count: number, basis: number) => string;
  /** "Each block is 2 racks." */
  legend: (size: number) => string;
}

export function UnitBars({ bars, basis, describe, legend }: UnitBarsProps) {
  const { size, total } = barBlocks(basis, basis);
  return (
    <>
      <ul role="list" className={styles.bars}>
        {bars.map(({ key, label, count }) => (
          <li key={key} className={styles.bar}>
            <span className={styles.label}>{label}</span>
            <span className={styles.count}>{describe(count, basis)}</span>
            <Blocks filled={barBlocks(count, basis).filled} total={total} />
          </li>
        ))}
      </ul>
      <p className={styles.legend}>{legend(size)}</p>
    </>
  );
}

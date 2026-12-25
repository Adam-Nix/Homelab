import pg from 'pg';

/** Runs one statement. Values always travel apart from the text. */
export interface Db {
  rows: <T>(text: string, values?: unknown[]) => Promise<T[]>;
}

const over = (client: pg.Pool | pg.PoolClient): Db => ({
  async rows<T>(text: string, values: unknown[] = []) {
    // The caller names the columns it asked for.
    return (await client.query(text, values)).rows as T[];
  },
});

export const direct = (pool: pg.Pool): Db => over(pool);

/** The one row, or undefined. */
export const first = async <T>(db: Db, text: string, values: unknown[] = []): Promise<T | undefined> =>
  (await db.rows<T>(text, values))[0];

/** The one row of a question that always has an answer. */
export async function one<T>(db: Db, text: string, values: unknown[] = []): Promise<T> {
  const row = await first<T>(db, text, values);
  if (row === undefined) throw new Error('The database gave no answer where there should be one.');
  return row;
}

export const errorCode = (error: unknown): string | undefined =>
  error instanceof pg.DatabaseError ? error.code : undefined;

/** Thrown to answer with a refusal, and yet keep what was written before it. */
export class KeepAndThrow extends Error {
  readonly reason: unknown;
  constructor(reason: unknown) {
    super('Refused, with what was written kept');
    this.reason = reason;
  }
}

/** All or nothing. Two changes that block each other are the database's to notice and ours to repeat. */
export async function transaction<T>(
  pool: pg.Pool,
  { readOnly }: { readOnly: boolean },
  work: (db: Db) => Promise<T>,
): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    const client = await pool.connect();
    let broken: Error | undefined;
    try {
      await client.query(readOnly ? 'begin isolation level repeatable read read only' : 'begin');
      const result = await work(over(client));
      await client.query('commit');
      return result;
    } catch (error) {
      const keep = error instanceof KeepAndThrow;
      await client.query(keep ? 'commit' : 'rollback').catch((failure: unknown) => {
        broken = failure instanceof Error ? failure : new Error('The connection was lost');
      });
      if (keep) throw error.reason;
      const again = ['40P01', '40001'].includes(errorCode(error) ?? '');
      if (!again || tries === 4) throw error;
    } finally {
      // A connection that could not even roll back is thrown away.
      client.release(broken);
    }
  }
}

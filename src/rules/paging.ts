import { badRequest } from './problems';

interface PageRequest {
  cursor?: string | undefined;
  limit?: number | undefined;
}

/** Which rows a page request asks for. */
export function pageOf({ cursor, limit = 20 }: PageRequest): { start: number; limit: number } {
  return { start: cursor === undefined ? 0 : offsetOf(cursor), limit };
}

export const cursorAt = (offset: number) => Buffer.from(JSON.stringify({ o: offset })).toString('base64url');

export function paginate<T>(all: T[], query: PageRequest) {
  const { start, limit } = pageOf(query);
  const end = start + limit;
  return { items: all.slice(start, end), nextCursor: end < all.length ? cursorAt(end) : null };
}

function offsetOf(cursor: string): number {
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof value === 'object' && value !== null && 'o' in value) {
      const offset = value.o;
      if (typeof offset === 'number' && Number.isInteger(offset) && offset >= 0 && offset <= 1_000_000) {
        return offset;
      }
    }
  } catch {
    // Falls through to the refusal below.
  }
  throw badRequest('cursor', 'Start again from the first page.');
}

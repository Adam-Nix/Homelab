import { tooMany } from '~/rules/problems';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** How often each thing may be done: this many times, in this long. */
export const limits = {
  linksToAddress: [5, HOUR],
  linksFromVisitor: [20, HOUR],
  /** From everybody together. It keeps the mail server from being used to bother strangers. */
  signUpLinks: [100, HOUR],
  signIns: [30, 10 * MINUTE],
  /** New accounts from one place. A passkey is enough to make one, so nothing else slows it down. */
  joins: [20, HOUR],
  handleChecks: [60, MINUTE],
  visitorReads: [300, MINUTE],
  memberReads: [600, MINUTE],
  /** Counted for each session, so that nobody else in an account can use up its owner's. */
  signOutsElsewhere: [10, MINUTE],
  changes: [120, MINUTE],
  imports: [10, HOUR],
  follows: [60, HOUR],
  reports: [5, HOUR],
} as const satisfies Record<string, readonly [times: number, within: number]>;

export type Limit = keyof typeof limits;

/** Counts attempts in memory. That is enough while there is one service, and a restart forgives. */
export class Limiter {
  private readonly attempts = new Map<string, number[]>();
  private readonly ignored: ReadonlySet<Limit>;

  /** `ignored` is for tests, where hundreds of people share one address. */
  constructor(ignored: Iterable<Limit> = []) {
    this.ignored = new Set(ignored);
  }

  /** Counts one attempt by `who`, or refuses it. */
  attempt(limit: Limit, who: string): void {
    if (this.ignored.has(limit)) return;
    const [times, within] = limits[limit];
    const key = `${limit} ${who}`;
    const now = Date.now();
    const recent = (this.attempts.get(key) ?? []).filter((at) => at > now - within);
    this.attempts.set(key, recent);
    if (recent.length >= times) {
      throw tooMany(Math.max(1, Math.ceil(((recent[0] ?? now) + within - now) / 1000)));
    }
    recent.push(now);
  }

  /** Forgets the ones that no longer count. */
  sweep(): void {
    const longest = Date.now() - HOUR;
    for (const [key, times] of this.attempts) {
      if ((times.at(-1) ?? 0) < longest) this.attempts.delete(key);
    }
  }
}

/** The part of it that the rest of the service uses. */
export type Limits = Pick<Limiter, 'attempt' | 'sweep'>;

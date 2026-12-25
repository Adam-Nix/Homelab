import type { AppRef } from '~/api/contract/catalogue';
import { buildSeed } from './build-seed';
import type { PersonRecord, ReportRecord } from './records';

export interface CatalogueEntry extends AppRef {
  slug: string;
  images: string[];
  description: string;
  officialUrl: string;
  similar: string[];
}

export interface EmailToken {
  email: string;
  signUp: { handle: string; displayName: string; inviteCode?: string | undefined } | null;
  next: string;
  expiresAt: number;
}

export interface Challenge {
  type: 'webauthn.create' | 'webauthn.get';
  challenge: string;
  expiresAt: number;
  signUp: { handle: string; displayName: string } | null;
}

export interface StoredResponse {
  fingerprint: string;
  status: number;
  headers: [string, string][];
  body: string | null;
  at: number;
}

export interface State {
  startedAt: number;
  catalogue: CatalogueEntry[];
  /** Catalogue apps and the ones people typed in themselves, by id. */
  apps: Map<string, AppRef>;
  /** Which person typed an app in. Catalogue apps are not listed. */
  appOwners: Map<string, string>;
  people: Map<string, PersonRecord>;
  /** Handles of deleted accounts, so that nobody can take over an old address. */
  retiredHandles: Set<string>;
  reports: ReportRecord[];
  hardwareChanges: Map<string, { id: string; at: string }[]>;
  sessions: Map<string, { handle: string; csrf: string; passkeyId: string | null; expiresAt: number }>;
  emailTokens: Map<string, EmailToken>;
  outbox: Map<string, { link: string; expiresAt: number }>;
  challenges: Map<string, Challenge>;
  /** Passkey credential id to handle. */
  passkeys: Map<string, string>;
  /** Keyed by `handle idempotency-key`. */
  replies: Map<string, StoredResponse>;
  attempts: Map<string, number[]>;
  pushSubscriptions: Map<string, { handle: string; endpoint: string }>;
  /** Drives the pretend network delay. */
  delayRandom: () => number;
}

const holder = globalThis as typeof globalThis & { homelabMockState?: State };

/** Kept on `globalThis` so that a development reload does not sign everyone out. */
export function store(): State {
  holder.homelabMockState ??= buildSeed(Date.now());
  return holder.homelabMockState;
}

/** Starts again from the seed. For tests. */
export function resetMock(): void {
  delete holder.homelabMockState;
}

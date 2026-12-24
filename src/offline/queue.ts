import { type DBSchema, type IDBPDatabase, deleteDB, openDB } from 'idb';
import type { MyRack } from '~/api/contract/racks';
import type { RackEdit, Refusal } from './rack-edit';
import { readRecord } from './schema';

export interface QueuedEdit {
  handle: string;
  /** Made once and sent with every try, so a repeat after a lost reply is harmless. */
  key: string;
  edit: RackEdit;
  /** The version of the rack the person was looking at. */
  etag: string;
  createdAt: string;
  /** Set before the first try: from then on the service may already have it. */
  attempted?: boolean;
}

export interface ServerCopy {
  rack: MyRack;
  etag: string;
  /** Words the waiting edits do not need were taken out after the session ended. */
  stripped?: boolean;
}

/** Everything kept on this device for one account. One record, so each change is atomic. */
export interface AccountRecord {
  handle: string;
  /** The last copy from the service. Waiting edits build on this. */
  server: ServerCopy | null;
  /** Oldest first. */
  edits: QueuedEdit[];
  /** Ids made on this device and the ids the service gave the same things. */
  aliases: Record<string, string>;
  refused: Refusal[];
  /** Which tab is sending, where the browser has no locks. */
  lease: { by: string; until: number } | null;
  /** The service asked for nothing more until then. */
  notBefore: number;
}

export interface EditQueue {
  /** False means memory only: nothing survives closing the page. */
  durable: boolean;
  read: (handle: string) => Promise<AccountRecord>;
  update: (handle: string, change: (record: AccountRecord) => AccountRecord) => Promise<AccountRecord>;
  all: () => Promise<AccountRecord[]>;
  remove: (handle: string) => Promise<void>;
}

export const emptyRecord = (handle: string): AccountRecord => ({
  handle,
  server: null,
  edits: [],
  aliases: {},
  refused: [],
  lease: null,
  notBefore: 0,
});

const name = 'homelab-offline';

interface Schema extends DBSchema {
  accounts: { key: string; value: AccountRecord };
}

const memory = new Map<string, AccountRecord>();

const read = (handle: string, stored: unknown) => readRecord(handle, stored) ?? emptyRecord(handle);

const inMemory: EditQueue = {
  durable: false,
  read: (handle) => Promise.resolve(read(handle, memory.get(handle))),
  update: (handle, change) => {
    const next = change(read(handle, memory.get(handle)));
    memory.set(handle, next);
    return Promise.resolve(next);
  },
  all: () => Promise.resolve([...memory].map(([handle, stored]) => read(handle, stored))),
  remove: (handle) => Promise.resolve(void memory.delete(handle)),
};

const onDisk = (db: IDBPDatabase<Schema>): EditQueue => ({
  durable: true,
  read: async (handle) => read(handle, await db.get('accounts', handle)),
  update: async (handle, change) => {
    const transaction = db.transaction('accounts', 'readwrite');
    const next = change(read(handle, await transaction.store.get(handle)));
    await transaction.store.put(next);
    await transaction.done;
    return next;
  },
  all: async () => (await db.getAll('accounts')).map((stored) => read(stored.handle, stored)),
  remove: (handle) => db.delete('accounts', handle),
});

let open: Promise<IDBPDatabase<Schema> | null> | null = null;

async function connect() {
  try {
    return await openDB<Schema>(name, 1, {
      upgrade: (db) => {
        db.createObjectStore('accounts', { keyPath: 'handle' });
      },
      // Another tab is deleting everything: let go so that it can.
      blocking: () => void close(),
      terminated: () => {
        open = null;
      },
    });
  } catch {
    // Private windows and locked-down browsers can refuse storage altogether.
    return null;
  }
}

async function close() {
  const current = open;
  open = null;
  (await current)?.close();
}

export async function openQueue(): Promise<EditQueue> {
  open ??= connect();
  const db = await open;
  return db ? onDisk(db) : inMemory;
}

export async function dropQueue(): Promise<void> {
  memory.clear();
  await close();
  if (typeof indexedDB === 'undefined') return;
  // A tab that never lets go must not leave signing out hanging, nor pass for done.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The database is still open elsewhere.')), 2000);
  });
  try {
    await Promise.race([deleteDB(name), tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

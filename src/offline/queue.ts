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
  /** How often the service has failed on this edit, as opposed to not being reached. */
  failures?: number;
  /** Part of carrying out a choice between two versions, so it may only follow what was shown. */
  chosen?: boolean;
}

export interface ServerCopy {
  rack: MyRack;
  etag: string;
  /** Words the waiting edits do not need were taken out after the session ended. */
  stripped?: boolean;
  /** Whose words those were, by id. */
  bare?: string[];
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

/** Records the disk would not take, for example because it is full. Newer than what is on it. */
const unsaved = new Map<string, AccountRecord>();

const onDisk = (db: IDBPDatabase<Schema>): EditQueue => ({
  get durable() {
    return unsaved.size === 0;
  },
  read: async (handle) => read(handle, unsaved.get(handle) ?? (await db.get('accounts', handle))),
  update: async (handle, change) => {
    const transaction = db.transaction('accounts', 'readwrite');
    // A write that fails ends the transaction too. It is heard of below.
    const done = transaction.done;
    done.catch(() => undefined);
    const stored = await transaction.store.get(handle);
    const next = change(read(handle, unsaved.get(handle) ?? stored));
    try {
      await transaction.store.put(next);
      await done;
      unsaved.delete(handle);
    } catch (error) {
      // The work carries on in memory and is still sent. `durable` says it would not outlive the page.
      console.warn(error);
      unsaved.set(handle, next);
    }
    return next;
  },
  all: async () => {
    const stored = new Map((await db.getAll('accounts')).map((one) => [one.handle, one]));
    for (const [handle, record] of unsaved) stored.set(handle, record);
    return [...stored].map(([handle, one]) => read(handle, one));
  },
  remove: async (handle) => {
    unsaved.delete(handle);
    await db.delete('accounts', handle);
  },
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

/** Whether this browser will open the database at all. */
async function opens() {
  const db = await connect();
  db?.close();
  return db !== null;
}

export async function dropQueue(): Promise<void> {
  memory.clear();
  unsaved.clear();
  await close();
  if (typeof indexedDB === 'undefined') return;
  // A tab that never lets go must not leave signing out hanging, nor pass for done.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stillOpen = new Error('The database is still open elsewhere.');
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(stillOpen), 2000);
  });
  try {
    await Promise.race([deleteDB(name), tooLong]);
  } catch (error) {
    // A browser that refuses storage altogether holds nothing to clear.
    if (error === stillOpen || (await opens())) throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Enough of CacheStorage for tests: jsdom has none. */
export function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const address = (key: RequestInfo | URL) =>
    new URL(key instanceof Request ? key.url : key, 'https://rack.example').href;
  const open = (name: string) => {
    const entries = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, entries);
    return Promise.resolve({
      match: (key: RequestInfo) => Promise.resolve(entries.get(address(key))?.clone()),
      put: (key: RequestInfo, response: Response) => {
        entries.delete(address(key));
        entries.set(address(key), response);
        return Promise.resolve();
      },
      delete: (key: RequestInfo) => Promise.resolve(entries.delete(address(key))),
      keys: () => Promise.resolve([...entries.keys()].map((url) => new Request(url))),
    });
  };
  return {
    open,
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
  };
}

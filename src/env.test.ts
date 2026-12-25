// @vitest-environment node
afterEach(() => vi.unstubAllEnvs());

async function envWith(settings: Record<string, string>) {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import('./env.server')).env;
}

it('never takes a slip in the spelling for practice mode', async () => {
  await expect(envWith({ API_MODE: 'Real' })).rejects.toThrow('API_MODE');
  await expect(envWith({ API_MODE: '' })).rejects.toThrow('API_MODE');
  await expect(envWith({ API_MODE: 'real' })).rejects.toThrow('API_ORIGIN');
});

it('takes the first of several addresses as the site’s own, as the service does', async () => {
  const env = await envWith({ API_MODE: 'mock', SITE_ORIGIN: 'https://a.test, http://b.test' });
  expect(env.siteOrigin).toBe('https://a.test');
});

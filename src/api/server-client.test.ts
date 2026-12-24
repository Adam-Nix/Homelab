// @vitest-environment node
import { answer } from './gateway.server';
import { anonymousApi, apiFor } from './server-client.server';

vi.mock('./gateway.server', () => ({ answer: vi.fn() }));

const session = { person: null, role: 'visitor', csrfToken: 't', unreadNotifications: 0 };

/** A page request as `server/index.ts` leaves it. */
const page = new Request('http://site.test/@ada', {
  headers: {
    Cookie: 'hl_session=x',
    'X-Forwarded-For': '203.0.113.9',
    'X-Forwarded-Host': 'site.test',
    'X-Forwarded-Proto': 'https',
    'X-Other': 'no',
  },
});

async function sent(client: typeof apiFor) {
  vi.mocked(answer).mockResolvedValue(Response.json(session));
  await client(page).getSession();
  return vi.mocked(answer).mock.lastCall?.[0].headers;
}

const address = {
  'x-forwarded-for': '203.0.113.9',
  'x-forwarded-host': 'site.test',
  'x-forwarded-proto': 'https',
};

describe('asking the service while drawing a page', () => {
  it('says who is asking, with their cookie', async () => {
    const headers = Object.fromEntries((await sent(apiFor)) ?? []);
    expect(headers).toMatchObject({ ...address, cookie: 'hl_session=x' });
    expect(headers).not.toHaveProperty('x-other');
  });

  it('says so without a cookie for pictures and badges', async () => {
    const headers = Object.fromEntries((await sent(anonymousApi)) ?? []);
    expect(headers).toMatchObject(address);
    expect(headers).not.toHaveProperty('cookie');
  });
});

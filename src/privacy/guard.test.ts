import { checkText, type Finding } from './guard';

const kinds = (text: string) => checkText(text).map((finding) => finding.kind);
const blocked = (text: string) => checkText(text).some((finding) => finding.severity === 'block');

describe('checkText', () => {
  it.each<[string, Finding['kind']]>([
    ['my box is 192.168.1.20 upstairs', 'ip-address'],
    ['subnet 10.0.0.0/24.', 'ip-address'],
    ['public 8.8.8.8', 'ip-address'],
    ['reach it on fe80::1ff:fe23:4567:890a', 'ip-address'],
    ['2001:0db8:85a3:0000:0000:8a2e:0370:7334', 'ip-address'],
    ['loopback ::1 only', 'ip-address'],
    ['card aa:bb:cc:dd:ee:ff', 'ip-address'],
    ['it lives at nas.local.', 'domain'],
    ['router.home.arpa', 'domain'],
    ['see something.duckdns.org', 'domain'],
    ['open https://example.com/admin', 'domain'],
    ['(media.mydomain.co.uk)', 'domain'],
    ['mail me: sam@example.org', 'email'],
    ['go to localhost:8096', 'port'],
    ['it is on port 8443', 'port'],
    ['just :32400', 'port'],
  ])('warns about %s', (text, kind) => {
    expect(kinds(text)).toContain(kind);
    expect(blocked(text)).toBe(false);
  });

  it.each([
    `ghp_${'a1B2c3D4e5'.repeat(4)}`,
    'AKIAIOSFODNN7EXAMPLE',
    'xoxb-1234567890-abcdefghij',
    'sk-proj-abcdefghij1234567890ABCD',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.sig_value-123',
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    'Zm9vYmFyQmF6MTIzNDU2Nzg5MHF3ZXJ0eQ9aB',
    'd41d8cd98f00b204e9800998ecf8427e',
    'password: hunter2',
    'password: swordfish',
    'api_key=abcdef',
    'POSTGRES_PASSWORD=letmein',
    'the passphrase is Tr0ub4dor&3',
  ])('blocks %s', (text) => {
    expect(blocked(text)).toBe(true);
  });

  it.each([
    'Keeps the photos off other people’s computers, which was the point.',
    'Node.js and wiki.js, e.g. for notes, i.e. the usual.',
    'A 3.5 inch disk, v2 of the setup, 10.5 TB, 24/7, 16GB of memory.',
    'Backups run at 10:30 and 23:59:59. Screen is 16:9.',
    'Jellyfin, AdGuard Home, Home Assistant, Vaultwarden, Paperless-ngx, Uptime Kuma, Nginx Proxy Manager.',
    'It works.It really does.',
    'Password manager for the family. The secret: it just works for everyone.',
    'My token gesture towards documentation is a text file.',
    'A self-hosted-everything-since-2019 sort of person.',
    'Sonarr/Radarr/Prowlarr/Bazarr all together.',
    'Written in ASP.NET, apparently. std::vector too.',
    'changedetection.io watches the pages.',
    '',
  ])('leaves alone: %s', (text) => {
    expect(checkText(text)).toEqual([]);
  });

  it.each([
    'a'.repeat(10_000),
    'a.'.repeat(5_000),
    '.'.repeat(10_000),
    '1.'.repeat(5_000),
    'eyJ'.repeat(3_333),
    'a:'.repeat(5_000),
    '::'.repeat(5_000),
    'password:'.repeat(1_100),
    'aa:bb-'.repeat(1_700),
    `${'a@'.repeat(5_000)}b`,
    '-----BEGIN '.repeat(900),
    'xY1'.repeat(3_333),
  ])('stays fast on awkward input %#', (text) => {
    const started = performance.now();
    checkText(text);
    expect(performance.now() - started).toBeLessThan(50);
  });
});
